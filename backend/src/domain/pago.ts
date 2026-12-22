export type EstadoPago = 'INICIADO' | 'AUTORIZADO' | 'RECHAZADO' | 'PENDIENTE_CONCILIACION';

export class Pago {
  id: string; pedidoId?: string | null; reservaId?: string | null;
  idempotencyKey: string; transaccionId?: string | null; monto: number; moneda: string;
  estado: EstadoPago; motivoRechazo?: string | null; evidencia?: Record<string, unknown> | null; creadoEn: Date;

  esFinal() { return this.estado === 'AUTORIZADO' || this.estado === 'RECHAZADO'; }
}
export class EventoPasarela { eventoId: string; pagoId?: string | null; firmaValida: boolean; contenido: unknown; }
export class Reembolso {
  id: string; pagoId: string; idempotencyKey: string; transaccionId?: string | null;
  monto: number; estado: 'PENDIENTE' | 'COMPLETADO' | 'FALLIDO'; motivo: string; creadoEn: Date;
  pago?: Pago;
}
export class Comprobante { id: string; numero: string; pagoId: string; datos: Record<string, unknown>; emitidoEn: Date; }
