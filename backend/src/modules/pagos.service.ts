import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager, In, LessThan } from 'typeorm';
import { CupoFecha, Producto } from '../domain/catalogo';
import { ErrorDominio, conflicto, noEncontrado } from '../domain/errores';
import { Comprobante, EventoPasarela, Pago, Reembolso } from '../domain/pago';
import { DetallePedido, Pedido } from '../domain/pedido';
import { PaymentGateway, ResultadoCobro } from '../domain/puertos';
import { exigirComprador } from '../domain/reglas';
import { Reserva } from '../domain/reserva';
import { config } from '../infrastructure/config';
import { PedidosService } from './pedidos.service';
import { ReservasService } from './reservas.service';
import { Actor, Bitacora, Notificaciones, bloquear } from './soporte.service';

export type Operacion = { pedidoId: string } | { reservaId: string };

/** CU-08: servicio común a compras y reservas. */
@Injectable()
export class PagosService {
  private readonly log = new Logger('Pagos');
  constructor(private readonly ds: DataSource, private readonly pasarela: PaymentGateway, private readonly pedidos: PedidosService,
    private readonly reservas: ReservasService, private readonly bitacora: Bitacora, private readonly avisos: Notificaciones) {}

  async iniciar(actor: Actor, op: Operacion, idempotencyKey?: string) {
    exigirComprador(actor.rol);
    if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 100) {
      throw new ErrorDominio('VALIDACION', 'FALTA_IDEMPOTENCY_KEY', 'Falta la cabecera Idempotency-Key (de 8 a 100 caracteres).');
    }
    // Un intento anterior sin resultado se concilia antes de permitir otro cobro (CU-04 A4)
    const activo = (await this.ds.manager.findBy(Pago, op)).find((p) => p.estado !== 'RECHAZADO');
    if (activo && !activo.esFinal() && (activo.evidencia?.urlPago || activo.estado === 'PENDIENTE_CONCILIACION')) await this.conciliar(activo.id).catch(() => undefined);

    const { pago, descripcion } = await this.ds.transaction(async (em) => {
      const o = 'pedidoId' in op ? await bloquear(em, Pedido, op.pedidoId, 'el pedido') : await bloquear(em, Reserva, op.reservaId, 'la reserva');
      if (o.compradorId !== actor.id) throw noEncontrado('la operación');
      const texto = `AMARU-MDD ${o.codigo}`;
      const repetido = await em.findOneBy(Pago, { idempotencyKey });
      if (repetido) {
        if ((repetido.pedidoId ?? repetido.reservaId) !== o.id) throw conflicto('CLAVE_REUTILIZADA', 'Esa Idempotency-Key pertenece a otra operación.');
        return { pago: repetido, descripcion: texto };
      }
      if (o.estado !== 'PENDIENTE_PAGO') throw conflicto('ESTADO_INVALIDO', 'Esta operación no está pendiente de pago.');
      const vivo = (await em.findBy(Pago, op)).find((p) => p.estado !== 'RECHAZADO');
      if (vivo) return { pago: vivo, descripcion: texto };
      await this.exigirDisponibilidad(em, o);
      return { pago: await em.save(em.create(Pago, { ...op, idempotencyKey, monto: o.total, moneda: 'PEN', estado: 'INICIADO' })), descripcion: texto };
    });
    if (pago.esFinal() || pago.evidencia?.urlPago) return this.vista(pago);
    try {
      const { urlPago } = await this.pasarela.cobrar({ referencia: pago.id, monto: pago.monto, descripcion, urlRetorno: `${config.urlFrontend}/pago/${pago.id}` });
      await this.ds.query(`UPDATE pago SET evidencia = coalesce(evidencia, '{}') || jsonb_build_object('urlPago', $2::text) WHERE id = $1`, [pago.id, urlPago]);
      return { ...this.vista(pago), urlPago };
    } catch (e) {
      // No se sabe si la pasarela recibió el cobro: se consultará antes de repetirlo
      await this.ds.query(`UPDATE pago SET estado = 'PENDIENTE_CONCILIACION' WHERE id = $1 AND estado = 'INICIADO'`, [pago.id]);
      throw e;
    }
  }
  private async exigirDisponibilidad(em: EntityManager, o: Pedido | Reserva) {
    if (o instanceof Reserva) return (await em.findOneByOrFail(CupoFecha, { id: o.cupoFechaId })).exigirCupo(o.participantes);
    for (const d of await em.findBy(DetallePedido, { pedidoId: o.id })) {
      const p = await em.findOneByOrFail(Producto, { id: d.productoId });
      if (p.estado !== 'PUBLICADO' || !p.hayStock(d.cantidad)) throw conflicto('STOCK_INSUFICIENTE', `«${p.nombre}» ya no está disponible en esa cantidad.`, [{ productoId: p.id, disponible: p.stock }]);
    }
  }
  private vista(p: Pago) {
    return { id: p.id, estado: p.estado, monto: p.monto, motivoRechazo: p.motivoRechazo ?? null, pedidoId: p.pedidoId ?? null, reservaId: p.reservaId ?? null, urlPago: p.esFinal() ? null : ((p.evidencia?.urlPago as string) ?? null) };
  }
  async consultar(actor: Actor, id: string) {
    let p = await this.ds.manager.findOneBy(Pago, { id });
    if (!p) throw noEncontrado('el pago');
    const o = p.pedidoId ? await this.ds.manager.findOneByOrFail(Pedido, { id: p.pedidoId }) : await this.ds.manager.findOneByOrFail(Reserva, { id: p.reservaId! });
    if (actor.rol !== 'ADMINISTRADOR' && o.compradorId !== actor.id) throw noEncontrado('el pago');
    if (!p.esFinal()) {
      await this.conciliar(id).catch((e) => this.log.warn(`Conciliación de ${id}: ${e.message}`));
      p = await this.ds.manager.findOneByOrFail(Pago, { id });
    }
    const actual = p.pedidoId ? await this.ds.manager.findOneByOrFail(Pedido, { id: p.pedidoId }) : await this.ds.manager.findOneByOrFail(Reserva, { id: p.reservaId! });
    return { ...this.vista(p), codigo: actual.codigo, estadoOperacion: actual.estado };
  }

  // ---------- Resultado de la pasarela ----------
  async manejarCallback(cuerpo: Buffer, firma?: string) {
    const evento = this.pasarela.manejarCallback(cuerpo, firma);
    if (!evento) {
      this.log.warn('Callback de la pasarela con firma inválida');
      await this.ds.manager.insert(EventoPasarela, { eventoId: `invalido-${randomUUID()}`, firmaValida: false, contenido: { texto: cuerpo.toString('utf8').replace(/\0/g, '').slice(0, 2000) } as never });
      throw new ErrorDominio('NO_AUTENTICADO', 'FIRMA_INVALIDA', 'La firma de la notificación no es válida.');
    }
    const resultado = await this.ds.transaction(async (em) => {
      // El pago se bloquea antes de guardar el evento: la clave foránea tomaría un bloqueo compartido y dos eventos simultáneos se interbloquearían
      await em.query('SELECT id FROM pago WHERE id = $1::uuid FOR UPDATE', [evento.referencia]);
      const nuevo = await em.query(`INSERT INTO evento_pasarela (evento_id, pago_id, firma_valida, contenido) SELECT $1, id, true, $3 FROM pago WHERE id = $2::uuid ON CONFLICT DO NOTHING RETURNING evento_id`,
        [evento.eventoId, evento.referencia, evento]);
      if (!nuevo.length) return 'DUPLICADO_O_DESCONOCIDO';
      return this.aplicar(em, evento.referencia, evento);
    });
    this.despues();
    return { resultado };
  }
  async conciliar(pagoId: string) {
    const r = await this.pasarela.consultar(pagoId);
    const resultado = await this.ds.transaction((em) => this.aplicar(em, pagoId, r));
    this.despues();
    return resultado;
  }
  /** Único punto donde un pago cambia de estado. Repetirlo no tiene efecto. */
  private async aplicar(em: EntityManager, pagoId: string, r: ResultadoCobro): Promise<string> {
    const pago = await bloquear(em, Pago, pagoId, 'el pago');
    if (pago.estado === 'RECHAZADO' && r.estado === 'AUTORIZADO' && r.transaccionId && !pago.transaccionId) {
      // La pasarela cobró algo que aquí ya se dio por rechazado: se devuelve
      pago.transaccionId = r.transaccionId;
      await em.save(pago);
      await em.save(em.create(Reembolso, { pagoId, idempotencyKey: `tardio-${pagoId}`, monto: r.monto ?? pago.monto, estado: 'PENDIENTE', motivo: 'Autorización recibida después del rechazo' }));
      await this.bitacora.registrar(em, null, 'PAGO_INCONSISTENTE', 'pago', pago.id, { estado: 'RECHAZADO' }, r);
      return 'REEMBOLSO';
    }
    if (pago.esFinal()) return 'YA_PROCESADO';
    if (r.estado === 'PENDIENTE') return 'PENDIENTE';
    pago.evidencia = { ...pago.evidencia, respuesta: r };
    if (r.estado === 'RECHAZADO') {
      pago.estado = 'RECHAZADO';
      pago.motivoRechazo = r.motivo ?? 'Pago rechazado por la entidad emisora.';
      await em.save(pago);
      await this.bitacora.registrar(em, null, 'PAGO_RECHAZADO', 'pago', pago.id, null, { motivo: pago.motivoRechazo });
      return 'RECHAZADO';
    }
    if (r.monto !== pago.monto || !r.transaccionId) {
      pago.estado = 'PENDIENTE_CONCILIACION';
      await em.save(pago);
      await this.bitacora.registrar(em, null, 'PAGO_INCONSISTENTE', 'pago', pago.id, { monto: pago.monto }, r);
      return 'INCONSISTENTE';
    }
    pago.estado = 'AUTORIZADO';
    pago.transaccionId = r.transaccionId;
    await em.save(pago);
    await this.bitacora.registrar(em, null, 'PAGO_AUTORIZADO', 'pago', pago.id, null, { transaccionId: r.transaccionId, monto: pago.monto });
    const confirmada = pago.pedidoId ? await this.pedidos.confirmarPago(em, pago) : await this.reservas.confirmarPago(em, pago);
    if (confirmada) await this.emitirComprobante(em, pago);
    else await em.save(em.create(Reembolso, { pagoId: pago.id, idempotencyKey: `sin-disponibilidad-${pago.id}`, monto: pago.monto, estado: 'PENDIENTE', motivo: 'Sin disponibilidad al confirmar el pago' }));
    return confirmada ? 'AUTORIZADO' : 'REEMBOLSO';
  }
  private async emitirComprobante(em: EntityManager, pago: Pago) {
    const { usuarioId, ...datos } = pago.pedidoId ? await this.pedidos.datosComprobante(em, pago.pedidoId) : await this.reservas.datosComprobante(em, pago.reservaId!);
    const c = await em.save(em.create(Comprobante, { pagoId: pago.id, datos }));
    const lineas = datos.lineas.map((l) => `- ${l.cantidad} × ${l.descripcion}: S/ ${l.importe.toFixed(2)}`).join('\n');
    await this.avisos.encolar(em, usuarioId, 'COMPROBANTE', `${pago.pedidoId ? 'Comprobante de compra' : 'Constancia de reserva'} ${c.numero}`,
      `${pago.pedidoId ? 'Pedido' : 'Reserva'} ${datos.codigo}\n\n${lineas}\n${datos.costoEnvio ? `Envío: S/ ${datos.costoEnvio.toFixed(2)}\n` : ''}Total: S/ ${datos.total.toFixed(2)}\nTransacción: ${pago.transaccionId}\n\n${datos.notas}\n\nVer detalle: ${datos.enlace}\n\nDocumento interno sin valor tributario.`);
  }
  despues() {
    this.avisos.despachar();
    void this.procesarReembolsos().catch((e) => this.log.error(e));
  }

  // ---------- Reembolsos ----------
  /** La clave de idempotencia evita devolver dos veces si se repite el intento. */
  async procesarReembolsos() {
    for (const { id } of await this.ds.manager.find(Reembolso, { where: { estado: 'PENDIENTE' }, take: 20 })) {
      const r = await this.ds.manager.findOneOrFail(Reembolso, { where: { id }, relations: { pago: true } });
      try {
        const { transaccionId } = await this.pasarela.reembolsar({ transaccionId: r.pago!.transaccionId!, monto: r.monto, idempotencyKey: r.idempotencyKey });
        await this.ds.transaction(async (em) => {
          const hecho = await em.update(Reembolso, { id, estado: 'PENDIENTE' }, { estado: 'COMPLETADO', transaccionId });
          if (hecho.affected) await this.bitacora.registrar(em, null, 'REEMBOLSO_COMPLETADO', 'reembolso', id, null, { monto: r.monto, transaccionId });
        });
      } catch (e) {
        if (!(e instanceof ErrorDominio) || e.codigo !== 'RECHAZADO_POR_PROVEEDOR') { this.log.warn(`Reembolso ${id} pendiente: ${(e as Error).message}`); continue; }
        await this.ds.transaction(async (em) => {
          await em.update(Reembolso, { id }, { estado: 'FALLIDO' });
          await this.avisos.encolarARol(em, 'ADMINISTRADOR', 'REEMBOLSO', 'Un reembolso necesita atención', `La pasarela rechazó el reembolso ${id} por S/ ${r.monto.toFixed(2)}.`);
        });
      }
    }
  }
  /** El administrador reintenta un reembolso fallido. */
  async reintentarReembolso(actor: Actor, pagoId: string) {
    await this.ds.transaction(async (em) => {
      const r = await em.findOne(Reembolso, { where: { pagoId }, lock: { mode: 'pessimistic_write' } });
      if (!r) throw noEncontrado('el reembolso');
      if (r.estado === 'COMPLETADO') throw conflicto('YA_REEMBOLSADO', 'Este pago ya fue reembolsado.');
      await em.update(Reembolso, { id: r.id }, { estado: 'PENDIENTE' });
      await this.bitacora.registrar(em, actor, 'REINTENTAR_REEMBOLSO', 'reembolso', r.id, { estado: r.estado }, { estado: 'PENDIENTE' });
    });
    await this.procesarReembolsos();
    return this.ds.manager.findOneBy(Reembolso, { pagoId });
  }
  async conciliarPendientes() {
    const lista = await this.ds.manager.find(Pago, { where: { estado: In(['INICIADO', 'PENDIENTE_CONCILIACION']), creadoEn: LessThan(new Date(Date.now() - 60_000)) }, order: { creadoEn: 'DESC' }, take: 50 });
    let n = 0;
    for (const p of lista) {
      try { if ((await this.conciliar(p.id)) !== 'PENDIENTE') n++; } catch (e) { this.log.warn(`Conciliación de ${p.id}: ${(e as Error).message}`); }
    }
    return n;
  }
}
