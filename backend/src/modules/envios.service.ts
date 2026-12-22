import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Comision } from '../domain/comision';
import { Artesano } from '../domain/comunidad';
import { ErrorDominio, noEncontrado, prohibido } from '../domain/errores';
import { DetallePedido, Envio, EventoEnvio, Pedido } from '../domain/pedido';
import { EventoLogistico, FileStorage, LogisticsOperator } from '../domain/puertos';
import { fechaLima } from '../domain/reglas';
import { config } from '../infrastructure/config';
import { validarImagen } from '../infrastructure/archivos';
import { PedidosService } from './pedidos.service';
import { Actor, Bitacora, Notificaciones, bloquear } from './soporte.service';

const EXTENSION: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** CU-09 */
@Injectable()
export class EnviosService {
  constructor(private readonly ds: DataSource, private readonly operador: LogisticsOperator, private readonly archivos: FileStorage,
    private readonly pedidos: PedidosService, private readonly bitacora: Bitacora, private readonly avisos: Notificaciones) {}

  async delArtesano(actor: Actor) {
    const lista = await this.ds.manager.find(Envio, { where: { artesanoId: actor.artesanoId! }, relations: { pedido: true }, order: { creadoEn: 'DESC' }, take: 200 });
    return Promise.all(lista.map((e) => this.conDetalle(e)));
  }
  enRiesgo() {
    return this.ds.query(`SELECT e.id, e.fecha_limite::text "fechaLimite", e.estado, p.codigo, u.nombre artesano FROM envio e JOIN pedido p ON p.id = e.pedido_id JOIN artesano a ON a.id = e.artesano_id JOIN usuario u ON u.id = a.usuario_id
      WHERE (e.en_riesgo AND e.estado = 'PENDIENTE_PREPARACION') OR e.estado = 'INCIDENCIA' ORDER BY e.fecha_limite`);
  }
  private async conDetalle(e: Envio) {
    const { pedido, evidenciaUrl, ...resto } = e;
    const lineas = await this.ds.manager.findBy(DetallePedido, { pedidoId: e.pedidoId, artesanoId: e.artesanoId });
    return { ...resto, tieneEvidencia: !!evidenciaUrl, codigo: pedido!.codigo, direccionEntrega: pedido!.direccionEntrega, lineas: lineas.filter((l) => l.requiereEnvio).map((l) => ({ nombre: l.nombreProducto, cantidad: l.cantidad })) };
  }
  private async conAcceso(actor: Actor, id: string): Promise<Envio> {
    const e = await this.ds.manager.findOne(Envio, { where: { id }, relations: { pedido: true, eventos: true }, order: { eventos: { ocurridoEn: 'ASC' } } });
    const permitido = e && (actor.rol === 'ADMINISTRADOR' || e.artesanoId === actor.artesanoId || e.pedido!.compradorId === actor.id);
    if (!permitido) throw noEncontrado('el envío');
    return e;
  }
  private exigirDueno(actor: Actor, e: Envio) {
    if (e.artesanoId !== actor.artesanoId) throw prohibido('Este envío es de otro artesano.');
  }
  private async guardar(em: EntityManager, actor: Actor | null, e: Envio, antes: string, descripcion: string) {
    await em.save(e);
    await em.insert(EventoEnvio, { envioId: e.id, estado: e.estado, descripcion });
    await this.bitacora.registrar(em, actor, 'CAMBIAR_ESTADO', 'envio', e.id, { estado: antes }, { estado: e.estado, descripcion });
    const p = await this.pedidos.sincronizarConEnvios(em, e.pedidoId);
    await this.avisos.encolar(em, p.compradorId, 'ENVIO', `Pedido ${p.codigo}: novedades de tu entrega`, `${descripcion}\n\nSeguimiento: ${config.urlFrontend}/mi-cuenta/pedidos/${p.id}`);
  }

  async preparar(actor: Actor, id: string) {
    await this.ds.transaction(async (em) => {
      const e = await bloquear(em, Envio, id, 'el envío');
      this.exigirDueno(actor, e);
      const antes = e.estado;
      e.preparar();
      await this.guardar(em, actor, e, antes, e.modalidad === 'RECOJO' ? 'Tu pieza está lista para recoger en la comunidad.' : 'Tu pieza está lista para el despacho.');
    });
    this.avisos.despachar();
    return this.conDetalle(await this.conAcceso(actor, id));
  }
  async enviar(actor: Actor, id: string) {
    const previo = await this.conAcceso(actor, id);
    this.exigirDueno(actor, previo);
    previo.exigirDespachable();
    // La referencia cambia en cada nuevo intento tras una incidencia; repetir la misma no crea otro envío
    const intento = previo.eventos!.filter((x) => x.estado === 'INCIDENCIA').length;
    let guia: { operador: string; codigo: string };
    try {
      guia = await this.operador.crearEnvio({ referencia: `${id}-${intento}`, destino: previo.pedido!.direccionEntrega!, descripcion: `Pedido ${previo.pedido!.codigo}` });
    } catch (err) {
      if (err instanceof ErrorDominio && err.codigo === 'RECHAZADO_POR_PROVEEDOR') {
        await this.ds.transaction(async (em) => {
          await em.insert(EventoEnvio, { envioId: id, estado: previo.estado, descripcion: `El operador rechazó el servicio: ${err.message}` });
          await this.bitacora.registrar(em, actor, 'DESPACHO_RECHAZADO', 'envio', id, null, { motivo: err.message });
          await this.avisos.encolar(em, previo.pedido!.compradorId, 'ENVIO', `Pedido ${previo.pedido!.codigo}: reprogramamos el despacho`, 'El operador logístico no pudo aceptar el envío. El artesano lo volverá a coordinar.');
          await this.avisos.encolar(em, actor.id, 'ENVIO', `Pedido ${previo.pedido!.codigo}: despacho rechazado`, `${err.message} Vuelve a intentarlo más tarde.`);
        });
        this.avisos.despachar();
      }
      throw err;
    }
    await this.ds.transaction(async (em) => {
      const e = await bloquear(em, Envio, id);
      const antes = e.estado;
      if (e.codigoSeguimiento === guia.codigo && antes === 'ENVIADO') return;
      e.despachar(guia.operador, guia.codigo);
      await this.guardar(em, actor, e, antes, `Enviado con ${guia.operador}. Código de seguimiento: ${guia.codigo}.`);
    });
    this.avisos.despachar();
    return this.conDetalle(await this.conAcceso(actor, id));
  }

  /** Recojo: lo confirma el artesano. Envío: lo confirma el operador o, con evidencia, el administrador. */
  async entregar(actor: Actor, id: string, d: { tipo: 'FOTO' | 'FIRMA'; recibidoPor: string }, archivo?: Express.Multer.File) {
    const previo = await this.conAcceso(actor, id);
    if (actor.rol === 'ARTESANO' && previo.modalidad !== 'RECOJO') throw prohibido('La entrega la confirma el operador logístico.');
    const { extension } = validarImagen(archivo, 1);
    const url = await this.archivos.subir(archivo!.buffer, extension, 'privado');
    try { await this.registrarEntrega(actor, id, { ...d, url }); } catch (e) { await this.archivos.borrar(url); throw e; }
    return this.conDetalle(await this.conAcceso(actor, id));
  }
  private async registrarEntrega(actor: Actor | null, id: string, ev: { tipo: 'FOTO' | 'FIRMA'; url: string; recibidoPor?: string }) {
    await this.ds.transaction(async (em) => {
      const e = await bloquear(em, Envio, id);
      const antes = e.estado;
      e.entregar(ev);
      await this.guardar(em, actor, e, antes, `Entregado${ev.recibidoPor ? ` a ${ev.recibidoPor}` : ''}.`);
      const c = await em.findOneByOrFail(Comision, { pedidoId: e.pedidoId, artesanoId: e.artesanoId });
      c.habilitar(); // RN-11
      await em.save(c);
    });
    this.avisos.despachar();
  }

  // ---------- Avisos del operador ----------
  async manejarCallback(cuerpo: Buffer, firma?: string) {
    const ev = this.operador.registrarEntrega(cuerpo, firma);
    if (!ev) throw new ErrorDominio('NO_AUTENTICADO', 'FIRMA_INVALIDA', 'La firma de la notificación no es válida.');
    const e = await this.ds.manager.findOneBy(Envio, { codigoSeguimiento: ev.codigo });
    if (!e) throw noEncontrado('el envío');
    await this.aplicar(e, ev);
    return { resultado: 'OK' };
  }
  private async aplicar(e: Envio, ev: EventoLogistico) {
    if (e.estado === 'ENTREGADO' || ev.estado === 'ENVIADO') return;
    if (ev.estado === 'INCIDENCIA') {
      if (e.estado === 'INCIDENCIA' && e.detalleIncidencia === ev.detalle) return;
      await this.ds.transaction(async (em) => {
        const x = await bloquear(em, Envio, e.id);
        const antes = x.estado;
        x.registrarIncidencia(ev.detalle);
        await this.guardar(em, null, x, antes, `Incidencia: ${ev.detalle}`);
        await this.avisos.encolarARol(em, 'ADMINISTRADOR', 'ENVIO', 'Incidencia en un envío', `Guía ${ev.codigo}: ${ev.detalle}`);
        const a = await em.findOneByOrFail(Artesano, { id: x.artesanoId });
        await this.avisos.encolar(em, a.usuarioId, 'ENVIO', 'Incidencia en un envío', `Guía ${ev.codigo}: ${ev.detalle}`);
      });
      this.avisos.despachar();
      return;
    }
    // Sin evidencia válida se conserva el estado anterior (CU-09 A7)
    const extension = EXTENSION[ev.evidencia?.mime ?? ''];
    const datos = Buffer.from(ev.evidencia?.base64 ?? '', 'base64');
    let valida = !!extension && !!datos.length;
    if (valida) try { validarImagen({ buffer: datos, size: datos.length } as Express.Multer.File, 1); } catch { valida = false; }
    if (!valida) {
      await this.bitacora.registrar(this.ds.manager, null, 'EVIDENCIA_INVALIDA', 'envio', e.id, { estado: e.estado }, { detalle: ev.detalle });
      return;
    }
    const url = await this.archivos.subir(datos, extension, 'privado');
    try { await this.registrarEntrega(null, e.id, { tipo: ev.evidencia!.tipo, url, recibidoPor: ev.evidencia!.recibidoPor }); }
    catch (err) { await this.archivos.borrar(url); throw err; }
  }
  /** Seguimiento: consulta al operador si el paquete sigue en camino. */
  async tracking(actor: Actor, id: string) {
    let e = await this.conAcceso(actor, id);
    let avisoOperador: string | null = null;
    if (e.codigoSeguimiento && (e.estado === 'ENVIADO' || e.estado === 'INCIDENCIA')) {
      try {
        await this.aplicar(e, await this.operador.obtenerTracking(e.codigoSeguimiento));
        e = await this.conAcceso(actor, id);
      } catch (err) { avisoOperador = (err as Error).message; }
    }
    return { ...(await this.conDetalle(e)), avisoOperador };
  }
  async evidencia(actor: Actor, id: string) {
    const e = await this.conAcceso(actor, id);
    if (!e.evidenciaUrl) throw noEncontrado('la evidencia');
    return e.evidenciaUrl;
  }
  /** RN-09: marca los envíos vencidos y avisa al administrador. */
  async marcarVencidos() {
    const n = await this.ds.transaction(async (em) => {
      const hoy = fechaLima(new Date());
      const lista = (await em.find(Envio, { where: { estado: 'PENDIENTE_PREPARACION', enRiesgo: false }, lock: { mode: 'pessimistic_write' } })).filter((e) => e.estaVencido(hoy));
      for (const e of lista) {
        e.enRiesgo = true;
        await em.save(e);
        const p = await em.findOneByOrFail(Pedido, { id: e.pedidoId });
        const a = await em.findOneByOrFail(Artesano, { id: e.artesanoId });
        await this.bitacora.registrar(em, null, 'ENVIO_EN_RIESGO', 'envio', e.id, null, { fechaLimite: e.fechaLimite });
        await this.avisos.encolarARol(em, 'ADMINISTRADOR', 'ENVIO', `Pedido ${p.codigo} en riesgo`, `El plazo de preparación venció el ${e.fechaLimite}.`);
        await this.avisos.encolar(em, a.usuarioId, 'ENVIO', `Pedido ${p.codigo}: plazo vencido`, `Debías prepararlo hasta el ${e.fechaLimite}. Márcalo como listo cuanto antes.`);
      }
      return lista.length;
    });
    this.avisos.despachar();
    return n;
  }
}
