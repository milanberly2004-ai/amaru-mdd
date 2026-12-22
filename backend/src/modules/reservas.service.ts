import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { CupoFecha, Experiencia } from '../domain/catalogo';
import { Comision } from '../domain/comision';
import { Artesano, Usuario } from '../domain/comunidad';
import { conflicto, noEncontrado, prohibido, regla } from '../domain/errores';
import { Pago, Reembolso } from '../domain/pago';
import { PoliticaCancelacion, exigirComprador, redondear } from '../domain/reglas';
import { OrigenCancelacion, Reserva } from '../domain/reserva';
import { config } from '../infrastructure/config';
import { Actor, Bitacora, Configuracion, Notificaciones, bloquear, nuevoCodigo } from './soporte.service';

@Injectable()
export class ReservasService {
  constructor(private readonly ds: DataSource, private readonly cfg: Configuracion, private readonly bitacora: Bitacora, private readonly avisos: Notificaciones) {}

  async crear(actor: Actor, d: { experienciaId: string; cupoFechaId: string; participantes: number }) {
    exigirComprador(actor.rol);
    const e = await this.ds.manager.findOneBy(Experiencia, { id: d.experienciaId, estado: 'PUBLICADO' });
    if (!e) throw noEncontrado('esta experiencia');
    const cupo = await this.ds.manager.findOneBy(CupoFecha, { id: d.cupoFechaId, experienciaId: e.id });
    if (!cupo) throw noEncontrado('esa fecha');
    cupo.exigirCupo(d.participantes); // solo valida: los cupos se bloquean al autorizarse el pago (RN-08)
    const r = await this.ds.manager.save(this.ds.manager.create(Reserva, {
      codigo: nuevoCodigo('RS'), compradorId: actor.id, experienciaId: e.id, cupoFechaId: cupo.id, participantes: d.participantes, precioUnitario: e.precio,
      total: redondear(e.precio * d.participantes), estado: 'PENDIENTE_PAGO', politicaCancelacion: await this.cfg.valor<PoliticaCancelacion>('politica_cancelacion'),
    }));
    return this.detalle(actor, r.id);
  }

  /** Igual que en pedidos: false significa que el cupo se agotó durante el pago. */
  async confirmarPago(em: EntityManager, pago: Pago): Promise<boolean> {
    const r = await bloquear(em, Reserva, pago.reservaId!, 'la reserva');
    const cupo = await bloquear(em, CupoFecha, r.cupoFechaId);
    const e = await em.findOneByOrFail(Experiencia, { id: r.experienciaId });
    r.confirmarPago(pago);
    if (cupo.cupoDisponible() < r.participantes) {
      r.estado = 'CANCELADA';
      r.canceladaEn = new Date();
      r.canceladaPor = 'SISTEMA';
      r.montoReembolso = r.total;
      await em.save(r);
      await this.bitacora.registrar(em, null, 'CANCELAR_SIN_CUPO', 'reserva', r.id, { estado: 'PENDIENTE_PAGO' }, { estado: r.estado });
      await this.avisos.encolar(em, r.compradorId, 'RESERVA', `Reserva ${r.codigo} cancelada`, `Los cupos se agotaron mientras se procesaba el pago. Te devolvemos S/ ${r.total.toFixed(2)}.${await this.alternativas(em, r)}`);
      return false;
    }
    cupo.bloquear(r.participantes);
    await em.save([cupo]);
    await em.save(r);
    await em.save(em.create(Comision, { reservaId: r.id, artesanoId: e.artesanoId, base: r.total, tasa: await this.cfg.tasa(em, e.artesanoId), estado: 'PENDIENTE' }));
    const aviso = `${r.participantes} participante(s) para «${e.nombre}» el ${cupo.fecha} a las ${cupo.horaInicio.slice(0, 5)}.`;
    await this.avisos.encolarARol(em, 'COORDINADOR', 'RESERVA', `Nueva reserva ${r.codigo}`, aviso, e.comunidadId);
    await this.avisos.encolar(em, (await em.findOneByOrFail(Artesano, { id: e.artesanoId })).usuarioId, 'RESERVA', `Nueva reserva ${r.codigo}`, aviso);
    await this.bitacora.registrar(em, null, 'CONFIRMAR_PAGO', 'reserva', r.id, { estado: 'PENDIENTE_PAGO' }, { estado: r.estado, pagoId: pago.id });
    return true;
  }
  private async alternativas(em: EntityManager, r: Reserva) {
    const f = await em.query(`SELECT fecha::text FROM cupo_fecha WHERE experiencia_id = $1 AND id <> $2 AND habilitado AND cupos_libres >= $3 AND fecha > current_date ORDER BY fecha LIMIT 3`, [r.experienciaId, r.cupoFechaId, r.participantes]);
    return f.length ? ` Próximas fechas con cupo: ${f.map((x: { fecha: string }) => x.fecha).join(', ')}.` : '';
  }

  private async exigirAcceso(actor: Actor, r: Reserva | null, em = this.ds.manager): Promise<Reserva> {
    if (!r) throw noEncontrado('la reserva');
    if (actor.rol === 'ADMINISTRADOR' || r.compradorId === actor.id) return r;
    if (actor.rol === 'COORDINADOR') {
      const e = await em.findOneByOrFail(Experiencia, { id: r.experienciaId });
      if (e.comunidadId === actor.comunidadId) return r;
      throw prohibido('Solo puedes gestionar reservas de tu comunidad.');
    }
    throw noEncontrado('la reserva');
  }
  async vistaCancelacion(actor: Actor, id: string) {
    const r = await this.exigirAcceso(actor, await this.ds.manager.findOneBy(Reserva, { id }));
    const cupo = await this.ds.manager.findOneByOrFail(CupoFecha, { id: r.cupoFechaId });
    return r.calcularReembolso(cupo, actor.rol === 'COMPRADOR' ? 'COMPRADOR' : 'COMUNIDAD');
  }
  async cancelar(actor: Actor, id: string, d: { aceptaSinReembolso?: boolean; motivo?: string }) {
    const por: OrigenCancelacion = actor.rol === 'COMPRADOR' ? 'COMPRADOR' : 'COMUNIDAD';
    await this.ds.transaction(async (em) => {
      const r = await this.exigirAcceso(actor, await bloquear(em, Reserva, id, 'la reserva'), em);
      const cupo = await bloquear(em, CupoFecha, r.cupoFechaId);
      const antes = r.estado;
      const pago = (await em.findBy(Pago, { reservaId: id })).find((p) => p.estado !== 'RECHAZADO');
      if (antes === 'PENDIENTE_PAGO' && pago) throw conflicto('PAGO_EN_CURSO', 'Hay un pago en curso. Espera su resultado antes de cancelar.');
      const monto = r.cancelar(cupo, por);
      if (antes === 'CONFIRMADA' && monto === 0 && !d.aceptaSinReembolso) {
        throw regla('RN-07', 'CONFIRMAR_SIN_REEMBOLSO', 'Con esta anticipación no corresponde reembolso. Confirma si aun así quieres cancelar.');
      }
      await em.save([cupo]);
      await em.save(r);
      if (antes === 'CONFIRMADA') {
        const c = await em.findOneByOrFail(Comision, { reservaId: id });
        c.anular();
        await em.save(c);
        if (monto > 0) await em.save(em.create(Reembolso, { pagoId: pago!.id, idempotencyKey: `reserva-${id}`, monto, estado: 'PENDIENTE', motivo: `Cancelación por ${por.toLowerCase()} (RN-07)` }));
        const e = await em.findOneByOrFail(Experiencia, { id: r.experienciaId });
        await this.avisos.encolar(em, r.compradorId, 'RESERVA', `Reserva ${r.codigo} cancelada`,
          `${por === 'COMUNIDAD' ? `La comunidad canceló «${e.nombre}» del ${cupo.fecha}.${d.motivo ? ` Motivo: ${d.motivo}.` : ''}` : `Cancelaste «${e.nombre}» del ${cupo.fecha}.`} Reembolso: S/ ${monto.toFixed(2)}.${por === 'COMUNIDAD' ? await this.alternativas(em, r) : ''}`);
        await this.avisos.encolarARol(em, 'COORDINADOR', 'RESERVA', `Reserva ${r.codigo} cancelada`, `Se liberaron ${r.participantes} cupos de «${e.nombre}» del ${cupo.fecha}.`, e.comunidadId);
      }
      await this.bitacora.registrar(em, actor, 'CANCELAR', 'reserva', id, { estado: antes }, { estado: r.estado, por, monto, motivo: d.motivo });
    });
    this.avisos.despachar();
  }
  async marcarRealizada(actor: Actor, id: string) {
    await this.ds.transaction(async (em) => {
      const r = await this.exigirAcceso(actor, await bloquear(em, Reserva, id, 'la reserva'), em);
      r.marcarRealizada(await em.findOneByOrFail(CupoFecha, { id: r.cupoFechaId }));
      await em.save(r);
      const c = await em.findOneByOrFail(Comision, { reservaId: id });
      c.habilitar(); // RN-11
      await em.save(c);
      await this.bitacora.registrar(em, actor, 'MARCAR_REALIZADA', 'reserva', id, { estado: 'CONFIRMADA' }, { estado: r.estado });
      await this.avisos.encolar(em, r.compradorId, 'RESERVA', '¿Cómo te fue?', `Ya puedes dejar tu reseña de la reserva ${r.codigo}: ${config.urlFrontend}/mi-cuenta/reservas`);
    });
    this.avisos.despachar();
    return this.detalle(actor, id);
  }
  async listar(actor: Actor) {
    const cond = { COMPRADOR: 'r.comprador_id = $1', COORDINADOR: 'e.comunidad_id = $1', ARTESANO: 'e.artesano_id = $1', ADMINISTRADOR: '$1::text IS NOT NULL' }[actor.rol];
    const param = { COMPRADOR: actor.id, COORDINADOR: actor.comunidadId, ARTESANO: actor.artesanoId, ADMINISTRADOR: actor.id }[actor.rol];
    const visibles = actor.rol === 'COMPRADOR' ? '' : `AND r.estado <> 'PENDIENTE_PAGO'`;
    return this.ds.query(`SELECT ${this.columnas} WHERE ${cond} ${visibles} ORDER BY cf.fecha DESC, r.creado_en DESC LIMIT 200`, [param]);
  }
  private readonly columnas = `r.id, r.codigo, r.estado, r.participantes, r.precio_unitario::float8 "precioUnitario", r.total::float8 total, r.politica_cancelacion "politicaCancelacion",
    r.cancelada_por "canceladaPor", r.monto_reembolso::float8 "montoReembolso", r.creado_en "creadoEn", cf.fecha::text fecha, to_char(cf.hora_inicio, 'HH24:MI') "horaInicio",
    (cf.fecha + cf.hora_inicio) AT TIME ZONE 'America/Lima' <= now() iniciada, u.nombre comprador,
    json_build_object('id', e.id, 'nombre', e.nombre, 'puntoEncuentro', e.punto_encuentro, 'requisitos', e.requisitos, 'foto', (SELECT f.url FROM foto f WHERE f.experiencia_id = e.id ORDER BY f.orden LIMIT 1)) experiencia,
    (SELECT json_build_object('id', x.id, 'valoracion', x.valoracion, 'comentario', x.comentario, 'estado', x.estado) FROM resena x WHERE x.reserva_id = r.id) resena,
    (SELECT c.numero FROM comprobante c JOIN pago p ON p.id = c.pago_id WHERE p.reserva_id = r.id) comprobante
    FROM reserva r JOIN experiencia e ON e.id = r.experiencia_id JOIN cupo_fecha cf ON cf.id = r.cupo_fecha_id JOIN usuario u ON u.id = r.comprador_id`;
  async detalle(actor: Actor, id: string) {
    await this.exigirAcceso(actor, await this.ds.manager.findOneBy(Reserva, { id }));
    const [r] = await this.ds.query(`SELECT ${this.columnas} WHERE r.id = $1`, [id]);
    return r;
  }
  async datosComprobante(em: EntityManager, reservaId: string) {
    const r = await em.findOneByOrFail(Reserva, { id: reservaId });
    const [e, cupo, u] = [await em.findOneByOrFail(Experiencia, { id: r.experienciaId }), await em.findOneByOrFail(CupoFecha, { id: r.cupoFechaId }), await em.findOneByOrFail(Usuario, { id: r.compradorId })];
    const p = r.politicaCancelacion;
    return {
      usuarioId: r.compradorId, cliente: u.nombre, codigo: r.codigo, costoEnvio: 0, total: r.total, enlace: `${config.urlFrontend}/mi-cuenta/reservas`,
      lineas: [{ descripcion: `${e.nombre} — ${cupo.fecha}, ${cupo.horaInicio.slice(0, 5)}`, cantidad: r.participantes, precioUnitario: r.precioUnitario, importe: r.total }],
      notas: `Punto de encuentro: ${e.puntoEncuentro ?? 'por coordinar'}.\nCancelación: más de ${p.horasTotal} h antes, reembolso total; entre ${p.horasParcial} y ${p.horasTotal} h, ${p.porcentajeParcial} %; con menos, sin reembolso.`,
    };
  }
}
