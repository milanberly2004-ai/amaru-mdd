import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Comision, Liquidacion, calcularComision } from '../domain/comision';
import { Artesano } from '../domain/comunidad';
import { conflicto, noEncontrado } from '../domain/errores';
import { sumar } from '../domain/reglas';
import { Actor, Bitacora, Configuracion, Notificaciones, bloquear } from './soporte.service';

export interface Periodo { artesanoId: string; desde: string; hasta: string }

/** CU-11 */
@Injectable()
export class ComisionesService {
  constructor(private readonly ds: DataSource, private readonly cfg: Configuracion, private readonly bitacora: Bitacora, private readonly avisos: Notificaciones) {}

  /** RN-04: el artesano ve la comisión antes de publicar. */
  async simular(actor: Actor, precio: number) {
    return calcularComision(precio, await this.cfg.tasa(this.ds.manager, actor.artesanoId!));
  }
  async listar(actor: Actor, f: { estado?: string; artesanoId?: string }) {
    const params: unknown[] = [];
    const w = ['true'];
    const artesanoId = actor.rol === 'ARTESANO' ? actor.artesanoId : f.artesanoId;
    if (artesanoId) w.push(`c.artesano_id = $${params.push(artesanoId)}`);
    if (f.estado) w.push(`c.estado = $${params.push(f.estado)}`);
    const items = await this.ds.query(`SELECT c.id, c.artesano_id "artesanoId", u.nombre artesano, coalesce(p.codigo, r.codigo) operacion, CASE WHEN c.pedido_id IS NULL THEN 'RESERVA' ELSE 'PEDIDO' END origen,
        coalesce(p.estado::text, r.estado::text) "estadoOperacion", c.base::float8 base, c.tasa::float8 tasa, c.monto::float8 monto, c.neto_artesano::float8 "netoArtesano", c.estado, c.elegible_desde "elegibleDesde", c.liquidacion_id "liquidacionId", c.creado_en "creadoEn"
      FROM comision c JOIN artesano a ON a.id = c.artesano_id JOIN usuario u ON u.id = a.usuario_id LEFT JOIN pedido p ON p.id = c.pedido_id LEFT JOIN reserva r ON r.id = c.reserva_id
      WHERE ${w.join(' AND ')} ORDER BY c.creado_en DESC LIMIT 500`, params);
    const neto = (filtro: (c: { estado: string; elegibleDesde: string | null }) => boolean) => sumar(items.filter(filtro).map((c: { netoArtesano: number }) => c.netoArtesano));
    return { items, resumen: {
      porCumplir: neto((c) => c.estado === 'PENDIENTE' && !c.elegibleDesde), disponible: neto((c) => c.estado === 'PENDIENTE' && !!c.elegibleDesde), liquidado: neto((c) => c.estado === 'LIQUIDADA'),
    } };
  }
  liquidaciones(actor: Actor) {
    const propio = actor.rol === 'ARTESANO';
    return this.ds.query(`SELECT l.id, l.artesano_id "artesanoId", u.nombre artesano, l.periodo_desde::text "periodoDesde", l.periodo_hasta::text "periodoHasta", l.monto_bruto::float8 "montoBruto", l.monto_comision::float8 "montoComision",
        l.monto_artesano::float8 "montoArtesano", l.estado, l.referencia_pago "referenciaPago", l.fecha_pago "fechaPago", l.creado_en "creadoEn", (SELECT count(*)::int FROM comision c WHERE c.liquidacion_id = l.id) operaciones
      FROM liquidacion l JOIN artesano a ON a.id = l.artesano_id JOIN usuario u ON u.id = a.usuario_id ${propio ? 'WHERE l.artesano_id = $1' : ''} ORDER BY l.creado_en DESC`, propio ? [actor.artesanoId] : []);
  }
  /** Artesanos con importes disponibles. */
  beneficiarios() {
    return this.ds.query(`SELECT a.id, u.nombre, count(*)::int operaciones, sum(c.neto_artesano)::float8 disponible, a.cuenta_liquidacion "cuentaLiquidacion" FROM comision c JOIN artesano a ON a.id = c.artesano_id JOIN usuario u ON u.id = a.usuario_id
      WHERE c.estado = 'PENDIENTE' AND c.elegible_desde IS NOT NULL GROUP BY a.id, u.nombre ORDER BY u.nombre`);
  }
  /** RN-11: el periodo se refiere a la fecha en que la operación se cumplió. */
  private async elegibles(em: EntityManager, d: Periodo, conBloqueo: boolean): Promise<Comision[]> {
    const q = em.createQueryBuilder(Comision, 'c')
      .where(`c.artesanoId = :artesanoId AND c.estado = 'PENDIENTE' AND c.elegibleDesde IS NOT NULL`, { artesanoId: d.artesanoId })
      .andWhere(`(c.elegibleDesde AT TIME ZONE 'America/Lima')::date BETWEEN :desde AND :hasta`, { desde: d.desde, hasta: d.hasta }).orderBy('c.id');
    return (conBloqueo ? q.setLock('pessimistic_write') : q).getMany();
  }
  async previsualizar(actor: Actor, d: Periodo) {
    const ids = new Set((await this.elegibles(this.ds.manager, d, false)).map((c) => c.id));
    const { items } = await this.listar(actor, { artesanoId: d.artesanoId, estado: 'PENDIENTE' });
    const incluidas = items.filter((c: { id: string }) => ids.has(c.id));
    const total = (campo: string) => sumar(incluidas.map((c: Record<string, number>) => c[campo]));
    return { incluidas, excluidas: items.filter((c: { id: string }) => !ids.has(c.id)), montoBruto: total('base'), montoComision: total('monto'), montoArtesano: total('netoArtesano') };
  }
  async ejecutar(actor: Actor, d: Periodo & { montoEsperado: number; referenciaPago?: string }) {
    const id = await this.ds.transaction(async (em) => {
      const artesano = await em.findOneBy(Artesano, { id: d.artesanoId });
      if (!artesano) throw noEncontrado('al artesano');
      const comisiones = await this.elegibles(em, d, true);
      const l = em.create(Liquidacion, { artesanoId: d.artesanoId, periodoDesde: d.desde, periodoHasta: d.hasta, ejecutadaPor: actor.id });
      l.ejecutar(comisiones);
      if (l.montoArtesano !== d.montoEsperado) throw conflicto('MONTO_DISTINTO', 'Las operaciones cambiaron desde que las revisaste. Vuelve a revisar el detalle.', { montoArtesano: l.montoArtesano });
      if (d.referenciaPago) l.registrarPago(d.referenciaPago);
      await em.save(l);
      for (const c of comisiones) { c.estado = 'LIQUIDADA'; c.liquidacionId = l.id; await em.save(c); }
      await this.bitacora.registrar(em, actor, 'LIQUIDAR', 'liquidacion', l.id, null, { montoArtesano: l.montoArtesano, comisiones: comisiones.map((c) => c.id), estado: l.estado });
      await this.avisos.encolar(em, artesano.usuarioId, 'LIQUIDACION', 'Liquidación registrada',
        `Ventas: S/ ${l.montoBruto.toFixed(2)}\nComisión: S/ ${l.montoComision.toFixed(2)}\nRecibes: S/ ${l.montoArtesano.toFixed(2)}\nEstado: ${l.estado === 'PAGADA' ? `pagada (${l.referenciaPago})` : 'pendiente de pago'}`);
      return l.id;
    });
    this.avisos.despachar();
    return (await this.liquidaciones(actor)).find((l: { id: string }) => l.id === id);
  }
  /** CU-11 A7: la transferencia puede registrarse u observarse después, sin duplicar la liquidación. */
  async registrarPago(actor: Actor, id: string, d: { referenciaPago?: string }) {
    await this.ds.transaction(async (em) => {
      const l = await bloquear(em, Liquidacion, id, 'la liquidación');
      const antes = l.estado;
      if (d.referenciaPago) l.registrarPago(d.referenciaPago);
      else {
        if (l.estado === 'PAGADA') throw conflicto('YA_PAGADA', 'La liquidación ya está pagada.');
        l.estado = 'PAGO_OBSERVADO';
      }
      await em.save(l);
      await this.bitacora.registrar(em, actor, 'PAGO_LIQUIDACION', 'liquidacion', id, { estado: antes }, { estado: l.estado, referencia: d.referenciaPago });
      const a = await em.findOneByOrFail(Artesano, { id: l.artesanoId });
      await this.avisos.encolar(em, a.usuarioId, 'LIQUIDACION', l.estado === 'PAGADA' ? 'Liquidación pagada' : 'Tu liquidación tiene una observación', `Importe: S/ ${l.montoArtesano.toFixed(2)}.${d.referenciaPago ? ` Referencia: ${d.referenciaPago}.` : ' La transferencia no se completó; la estamos revisando.'}`);
    });
    this.avisos.despachar();
    return this.liquidaciones(actor);
  }
}
