import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ErrorDominio, noEncontrado, regla } from '../domain/errores';
import { DetallePedido, Pedido } from '../domain/pedido';
import { Resena } from '../domain/resena';
import { Reserva } from '../domain/reserva';
import { Actor, Bitacora, Configuracion, bloquear } from './soporte.service';

/** CU-06 */
@Injectable()
export class ResenasService {
  constructor(private readonly ds: DataSource, private readonly cfg: Configuracion, private readonly bitacora: Bitacora) {}

  elegibles(actor: Actor) {
    return this.ds.query(`SELECT 'PEDIDO' tipo, p.id, p.codigo, json_agg(json_build_object('productoId', d.producto_id, 'nombre', d.nombre_producto)) productos FROM pedido p JOIN detalle_pedido d ON d.pedido_id = p.id
        WHERE p.comprador_id = $1 AND p.estado = 'ENTREGADO' AND NOT EXISTS (SELECT 1 FROM resena r WHERE r.pedido_id = p.id) GROUP BY p.id
      UNION ALL SELECT 'RESERVA', rs.id, rs.codigo, json_build_array(json_build_object('nombre', e.nombre)) FROM reserva rs JOIN experiencia e ON e.id = rs.experiencia_id
        WHERE rs.comprador_id = $1 AND rs.estado = 'REALIZADA' AND NOT EXISTS (SELECT 1 FROM resena r WHERE r.reserva_id = rs.id)`, [actor.id]);
  }
  async crear(actor: Actor, d: { pedidoId?: string; productoId?: string; reservaId?: string; valoracion: number; comentario: string }) {
    if (!d.pedidoId === !d.reservaId) throw new ErrorDominio('VALIDACION', 'OPERACION_REQUERIDA', 'Indica un pedido o una reserva.');
    return this.ds.transaction(async (em) => {
      const op = d.pedidoId ? await bloquear(em, Pedido, d.pedidoId, 'el pedido') : await bloquear(em, Reserva, d.reservaId!, 'la reserva');
      if (op.compradorId !== actor.id) throw noEncontrado('la operación');
      Resena.exigirElegible(op.estado, await em.existsBy(Resena, d.pedidoId ? { pedidoId: op.id } : { reservaId: op.id }));
      if (d.pedidoId && !(d.productoId && (await em.existsBy(DetallePedido, { pedidoId: op.id, productoId: d.productoId })))) {
        throw regla('RN-10', 'PRODUCTO_NO_COMPRADO', 'Elige una pieza de ese pedido.', { productoId: 'Elige una pieza del pedido.' });
      }
      const r = em.create(Resena, { autorId: actor.id, pedidoId: d.pedidoId ?? null, productoId: d.pedidoId ? d.productoId : null, reservaId: d.reservaId ?? null });
      r.escribir(d.valoracion, d.comentario);
      return em.save(r);
    });
  }
  async editar(actor: Actor, id: string, d: { valoracion: number; comentario: string }) {
    const dias = await this.cfg.valor<number>('dias_edicion_resena');
    return this.ds.transaction(async (em) => {
      const r = await bloquear(em, Resena, id, 'la reseña');
      if (r.autorId !== actor.id) throw noEncontrado('la reseña');
      if (!r.esEditable(dias)) throw regla('RN-10', 'RESENA_NO_EDITABLE', `Una reseña solo puede editarse durante ${dias} días.`);
      const oculta = r.estado === 'OCULTA';
      r.escribir(d.valoracion, d.comentario);
      if (oculta) r.estado = 'PENDIENTE_MODERACION';
      return em.save(r);
    });
  }
  porModerar() { return this.consulta(''); }
  mias(actor: Actor) { return this.consulta('WHERE r.autor_id = $1', [actor.id]); }
  private consulta(donde: string, params: unknown[] = []) {
    return this.ds.query(`SELECT r.id, r.valoracion, r.comentario, r.estado, r.creado_en "creadoEn", u.nombre autor, coalesce(p.nombre, e.nombre) sobre FROM resena r JOIN usuario u ON u.id = r.autor_id
      LEFT JOIN producto p ON p.id = r.producto_id LEFT JOIN reserva rs ON rs.id = r.reserva_id LEFT JOIN experiencia e ON e.id = rs.experiencia_id ${donde}
      ORDER BY (r.estado = 'PENDIENTE_MODERACION') DESC, r.creado_en DESC LIMIT 100`, params);
  }
  async moderar(actor: Actor, id: string, estado: 'PUBLICADA' | 'OCULTA') {
    return this.ds.transaction(async (em) => {
      const r = await bloquear(em, Resena, id, 'la reseña');
      const antes = r.estado;
      r.estado = estado;
      await this.bitacora.registrar(em, actor, 'MODERAR', 'resena', id, { estado: antes }, { estado });
      return em.save(r);
    });
  }
}
