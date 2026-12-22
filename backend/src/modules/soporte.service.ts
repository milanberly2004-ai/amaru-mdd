import { Injectable, Logger } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { DataSource, EntityManager, LessThanOrEqual } from 'typeorm';
import { Consentimiento, Usuario } from '../domain/comunidad';
import { noEncontrado } from '../domain/errores';
import { MailService } from '../domain/puertos';
import { PoliticaCancelacion, Rol } from '../domain/reglas';
import { BitacoraAuditoria, Notificacion } from '../domain/sistema';

/** Quién ejecuta la acción. */
export interface Actor { id: string; rol: Rol; nombre: string; comunidadId?: string | null; artesanoId?: string | null; ip?: string }

export const nuevoCodigo = (prefijo: string) => {
  const letras = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return `${prefijo}-${[...randomBytes(8)].map((b) => letras[b % letras.length]).join('')}`;
};

/** SELECT … FOR UPDATE por id. */
export async function bloquear<T extends { id: string }>(em: EntityManager, C: new () => T, id: string, que = 'el registro'): Promise<T> {
  const fila = await em.findOne(C, { where: { id } as never, lock: { mode: 'pessimistic_write' } });
  if (!fila) throw noEncontrado(que);
  return fila;
}
/** Bloquea varias filas siempre en el mismo orden para evitar interbloqueos. */
export async function bloquearVarios<T extends { id: string }>(em: EntityManager, C: new () => T, ids: string[]): Promise<Map<string, T>> {
  const filas = new Map<string, T>();
  for (const id of [...new Set(ids)].sort()) filas.set(id, await bloquear(em, C, id));
  return filas;
}

@Injectable()
export class Bitacora {
  /** RN-12: usa la transacción de la operación; si falla el registro, no hay operación. */
  async registrar(em: EntityManager, actor: Actor | null, accion: string, entidad: string, entidadId: string | null, antes?: unknown, despues?: unknown) {
    await em.insert(BitacoraAuditoria, {
      usuarioId: actor?.id ?? null, ip: actor?.ip ?? null, accion, entidad, entidadId,
      datosAntes: (antes ?? null) as never, datosDespues: (despues ?? null) as never,
    });
  }
}

@Injectable()
export class Configuracion {
  constructor(private readonly ds: DataSource) {}
  async valor<T>(clave: string, em: EntityManager = this.ds.manager): Promise<T> {
    const [fila] = await em.query('SELECT valor FROM configuracion WHERE clave = $1', [clave]);
    if (!fila) throw new Error(`Falta la configuración ${clave}`);
    return fila.valor as T;
  }
  async publica() {
    const [tasaComision, tipoCambioUsd, politicaCancelacion, diasPreparacion] = await Promise.all([
      this.valor<number>('tasa_comision'), this.valor<number>('tipo_cambio_usd'),
      this.valor<PoliticaCancelacion>('politica_cancelacion'), this.valor<number>('dias_habiles_preparacion'),
    ]);
    return { tasaComision, tipoCambioUsd, politicaCancelacion, diasPreparacion };
  }
  /** Tasa pactada con el artesano o, si no hay, la general. */
  async tasa(em: EntityManager, artesanoId: string): Promise<number> {
    const [a] = await em.query('SELECT comision_aplicada t FROM artesano WHERE id = $1', [artesanoId]);
    return a?.t == null ? this.valor<number>('tasa_comision', em) : Number(a.t);
  }
  async feriados(em: EntityManager): Promise<Set<string>> {
    const filas: { f: string }[] = await em.query('SELECT fecha::text f FROM feriado');
    return new Set(filas.map((x) => x.f));
  }
}

/** Consentimiento que rige hoy en la comunidad, si existe (RN-05). */
export async function consentimientoVigente(em: EntityManager, comunidadId?: string | null) {
  if (!comunidadId) return null;
  const lista = await em.find(Consentimiento, { where: { comunidadId, estado: 'VIGENTE' } });
  return lista.find((c) => c.estaVigente()) ?? null;
}

const MAX_INTENTOS = 6;
@Injectable()
export class Notificaciones {
  private readonly log = new Logger('Notificaciones');
  private enCurso: Promise<void> | null = null;
  constructor(private readonly ds: DataSource, private readonly correo: MailService) {}

  /** Encola el aviso dentro de la transacción; el envío ocurre después. */
  async encolar(em: EntityManager, usuarioId: string, tipo: string, asunto: string, cuerpo: string) {
    await em.insert(Notificacion, { usuarioId, tipo, asunto, cuerpo, estado: 'PENDIENTE', intentos: 0, proximoIntento: new Date() });
  }
  async encolarARol(em: EntityManager, rol: Rol, tipo: string, asunto: string, cuerpo: string, comunidadId?: string | null) {
    const destinatarios = await em.find(Usuario, { where: { rol, activo: true, ...(comunidadId ? { comunidadId } : {}) } });
    for (const u of destinatarios) await this.encolar(em, u.id, tipo, asunto, cuerpo);
  }
  /** Intenta enviar sin hacer esperar a quien llama. */
  despachar() { void this.enviarPendientes().catch((e) => this.log.error(e)); }

  enviarPendientes(): Promise<void> {
    this.enCurso ??= this.procesar().finally(() => { this.enCurso = null; });
    return this.enCurso;
  }
  private async procesar() {
    const cola = await this.ds.manager.find(Notificacion, {
      where: { estado: 'PENDIENTE', proximoIntento: LessThanOrEqual(new Date()) }, order: { creadoEn: 'ASC' }, take: 50,
    });
    for (const n of cola) {
      const u = await this.ds.manager.findOneByOrFail(Usuario, { id: n.usuarioId });
      const mensaje = { para: u.email, asunto: n.asunto, texto: `Hola, ${u.nombre}:\n\n${n.cuerpo}\n\nAMARU-MDD` };
      try {
        await (n.tipo === 'COMPROBANTE' ? this.correo.enviarComprobante(mensaje) : this.correo.enviarNotificacion(mensaje));
        n.estado = 'ENVIADA';
        n.enviadoEn = new Date();
      } catch (e) {
        n.ultimoError = (e as Error).message;
        n.proximoIntento = new Date(Date.now() + 60_000 * 2 ** n.intentos);
        if (n.intentos + 1 >= MAX_INTENTOS) n.estado = 'FALLIDA';
        this.log.warn(`Correo ${n.id} no enviado: ${n.ultimoError}`);
      }
      n.intentos++;
      await this.ds.manager.save(n);
    }
  }
}
