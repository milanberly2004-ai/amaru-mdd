import { CupoFecha, Experiencia } from './catalogo';
import { conflicto, regla } from './errores';
import { Pago } from './pago';
import { exigirPagoAutorizado } from './pedido';
import { PoliticaCancelacion, porcentajeReembolso, redondear } from './reglas';

export type OrigenCancelacion = 'COMPRADOR' | 'COMUNIDAD' | 'SISTEMA';

export class Reserva {
  id: string; codigo: string; compradorId: string; experienciaId: string; cupoFechaId: string;
  participantes: number; precioUnitario: number; total: number; politicaCancelacion: PoliticaCancelacion;
  estado: 'PENDIENTE_PAGO' | 'CONFIRMADA' | 'REALIZADA' | 'CANCELADA';
  confirmadaEn?: Date | null; realizadaEn?: Date | null; canceladaEn?: Date | null;
  canceladaPor?: OrigenCancelacion | null; montoReembolso?: number | null; creadoEn: Date;
  experiencia?: Experiencia; cupo?: CupoFecha;

  confirmarPago(pago: Pago) {
    if (this.estado !== 'PENDIENTE_PAGO') throw conflicto('ESTADO_INVALIDO', 'La reserva no está pendiente de pago.');
    exigirPagoAutorizado(pago, this);
    this.estado = 'CONFIRMADA';
    this.confirmadaEn = new Date();
  }
  /** RN-07. Si cancela la comunidad o el sistema, se devuelve todo. */
  calcularReembolso(cupo: CupoFecha, por: OrigenCancelacion, ahora = new Date()) {
    if (this.estado !== 'CONFIRMADA') return { porcentaje: 0, monto: 0 };
    const horas = (cupo.inicio().getTime() - ahora.getTime()) / 3_600_000;
    const porcentaje = por === 'COMPRADOR' ? porcentajeReembolso(horas, this.politicaCancelacion) : 100;
    return { porcentaje, monto: redondear((this.total * porcentaje) / 100) };
  }
  /** Devuelve el importe a reembolsar y libera los cupos bloqueados. */
  cancelar(cupo: CupoFecha, por: OrigenCancelacion, ahora = new Date()): number {
    if (this.estado !== 'CONFIRMADA' && this.estado !== 'PENDIENTE_PAGO') {
      throw conflicto('ESTADO_INVALIDO', 'Esta reserva ya no se puede cancelar.');
    }
    if (por === 'COMPRADOR' && cupo.inicio() <= ahora) {
      throw regla('RN-07', 'EXPERIENCIA_INICIADA', 'La experiencia ya comenzó: no se puede cancelar.');
    }
    const { monto } = this.calcularReembolso(cupo, por, ahora);
    if (this.estado === 'CONFIRMADA') cupo.liberar(this.participantes);
    this.estado = 'CANCELADA';
    this.canceladaEn = ahora;
    this.canceladaPor = por;
    this.montoReembolso = monto;
    return monto;
  }
  marcarRealizada(cupo: CupoFecha, ahora = new Date()) {
    if (this.estado !== 'CONFIRMADA') throw conflicto('ESTADO_INVALIDO', 'Solo una reserva confirmada puede marcarse como realizada.');
    if (cupo.inicio() > ahora) throw regla('RN-11', 'EXPERIENCIA_FUTURA', 'La experiencia todavía no se ha realizado.');
    this.estado = 'REALIZADA';
    this.realizadaEn = ahora;
  }
}
