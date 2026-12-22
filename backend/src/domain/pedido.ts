import { conflicto, regla } from './errores';
import { Pago } from './pago';
import { sumar } from './reglas';
import { Artesano } from './comunidad';

export type EstadoPedido = 'PENDIENTE_PAGO' | 'PAGADO' | 'EN_PREPARACION' | 'ENVIADO' | 'ENTREGADO' | 'CANCELADO';
export type Modalidad = 'ENVIO' | 'RECOJO' | 'DIGITAL';
export type EstadoEnvio = 'PENDIENTE_PREPARACION' | 'LISTO_DESPACHO' | 'ENVIADO' | 'ENTREGADO' | 'INCIDENCIA';

/** RN-08: ni un pedido ni una reserva se confirman sin un pago autorizado que les corresponda. */
export function exigirPagoAutorizado(pago: Pago, operacion: { id: string; total: number }) {
  const mismaOperacion = pago.pedidoId === operacion.id || pago.reservaId === operacion.id;
  if (pago.estado !== 'AUTORIZADO' || !pago.transaccionId || !mismaOperacion || pago.monto !== operacion.total) {
    throw regla('RN-08', 'PAGO_NO_AUTORIZADO', 'La pasarela no ha autorizado el pago de esta operación.');
  }
}

export class DetallePedido {
  id: string; pedidoId: string; productoId: string; artesanoId: string;
  nombreProducto: string; precioUnitario: number; cantidad: number; requiereEnvio: boolean;
  importe() { return sumar(Array(this.cantidad).fill(this.precioUnitario)); }
}

export class Pedido {
  id: string; codigo: string; compradorId: string; estado: EstadoPedido; modalidad: Modalidad;
  direccionEntrega?: Record<string, string> | null;
  subtotal: number; costoEnvio: number; total: number;
  pagadoEn?: Date | null; entregadoEn?: Date | null; canceladoEn?: Date | null; motivoCancelacion?: string | null; creadoEn: Date;
  detalles?: DetallePedido[]; envios?: Envio[];

  calcularTotal(): number {
    this.subtotal = sumar((this.detalles ?? []).map((d) => d.importe()));
    this.total = sumar([this.subtotal, this.costoEnvio]);
    return this.total;
  }
  confirmarPago(pago: Pago) {
    if (this.estado !== 'PENDIENTE_PAGO') throw conflicto('ESTADO_INVALIDO', 'El pedido no está pendiente de pago.');
    exigirPagoAutorizado(pago, this);
    this.estado = 'PAGADO';
    this.pagadoEn = new Date();
  }
  cancelar(motivo: string) {
    this.estado = 'CANCELADO';
    this.canceladoEn = new Date();
    this.motivoCancelacion = motivo;
  }
  /** El estado del pedido resume el de sus envíos (uno por artesano). */
  actualizarSegunEnvios(envios: Envio[]) {
    if (this.estado === 'CANCELADO' || this.estado === 'PENDIENTE_PAGO') return;
    const todos = (...e: EstadoEnvio[]) => envios.every((x) => e.includes(x.estado));
    if (todos('ENTREGADO')) {
      this.estado = 'ENTREGADO';
      this.entregadoEn ??= new Date();
    } else if (todos('ENVIADO', 'ENTREGADO', 'INCIDENCIA')) this.estado = 'ENVIADO';
    else if (todos('PENDIENTE_PREPARACION')) this.estado = 'PAGADO';
    else this.estado = 'EN_PREPARACION';
  }
  /** Importe de productos por artesano: base de su comisión. */
  baseDe(artesanoId: string) {
    return sumar((this.detalles ?? []).filter((d) => d.artesanoId === artesanoId).map((d) => d.importe()));
  }
}

export interface Evidencia { tipo: 'FOTO' | 'FIRMA'; url: string; recibidoPor?: string }

export class Envio {
  id: string; pedidoId: string; artesanoId: string; modalidad: 'ENVIO' | 'RECOJO'; estado: EstadoEnvio;
  fechaLimite: string; enRiesgo: boolean; operador?: string | null; codigoSeguimiento?: string | null;
  evidenciaTipo?: 'FOTO' | 'FIRMA' | null; evidenciaUrl?: string | null; recibidoPor?: string | null;
  detalleIncidencia?: string | null; listoEn?: Date | null; enviadoEn?: Date | null; entregadoEn?: Date | null; creadoEn: Date;
  pedido?: Pedido; artesano?: Artesano; eventos?: EventoEnvio[];

  /** RN-09: vencido el plazo sin preparar, el envío queda en riesgo. */
  estaVencido(hoy: string) { return this.estado === 'PENDIENTE_PREPARACION' && this.fechaLimite < hoy; }

  preparar() {
    this.exigir(['PENDIENTE_PREPARACION'], 'El paquete ya fue preparado.');
    this.estado = 'LISTO_DESPACHO';
    this.listoEn = new Date();
  }
  despachar(operador: string, codigo: string) {
    this.exigirDespachable();
    this.estado = 'ENVIADO';
    this.operador = operador;
    this.codigoSeguimiento = codigo;
    this.enviadoEn = new Date();
    this.detalleIncidencia = null;
  }
  exigirDespachable() {
    if (this.modalidad !== 'ENVIO') throw conflicto('ES_RECOJO', 'Este pedido se recoge en la comunidad: no necesita despacho.');
    this.exigir(['LISTO_DESPACHO', 'INCIDENCIA'], 'Primero marca el paquete como listo.');
  }
  registrarIncidencia(detalle: string) {
    this.exigir(['ENVIADO', 'INCIDENCIA'], 'Solo un envío en camino puede tener incidencias.');
    this.estado = 'INCIDENCIA';
    this.detalleIncidencia = detalle;
  }
  entregar(e: Evidencia) {
    if (!e?.url || !['FOTO', 'FIRMA'].includes(e.tipo)) {
      throw regla('RN-11', 'SIN_EVIDENCIA', 'La entrega necesita una foto o una firma como evidencia.');
    }
    this.exigir(this.modalidad === 'RECOJO' ? ['LISTO_DESPACHO'] : ['ENVIADO', 'INCIDENCIA'], 'El paquete todavía no puede marcarse como entregado.');
    this.estado = 'ENTREGADO';
    this.evidenciaTipo = e.tipo;
    this.evidenciaUrl = e.url;
    this.recibidoPor = e.recibidoPor ?? null;
    this.entregadoEn = new Date();
  }
  private exigir(estados: EstadoEnvio[], mensaje: string) {
    if (!estados.includes(this.estado)) throw conflicto('ESTADO_INVALIDO', mensaje);
  }
}
export class EventoEnvio { id: string; envioId: string; estado: EstadoEnvio; descripcion: string; ocurridoEn: Date; }
