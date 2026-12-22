import { regla } from './errores';
import { redondear, sumar } from './reglas';

/** RN-04: porcentaje sobre el importe de la venta, sin envío. */
export function calcularComision(base: number, tasa: number) {
  const monto = redondear(base * tasa);
  return { base, tasa, monto, netoArtesano: redondear(base - monto) };
}

export class Comision {
  id: string; pedidoId?: string | null; reservaId?: string | null; artesanoId: string;
  base: number; tasa: number; monto: number; netoArtesano: number;
  estado: 'PENDIENTE' | 'LIQUIDADA' | 'ANULADA'; elegibleDesde?: Date | null; liquidacionId?: string | null; creadoEn: Date;

  calcular(): number {
    const c = calcularComision(this.base, this.tasa);
    this.monto = c.monto;
    this.netoArtesano = c.netoArtesano;
    return this.monto;
  }
  /** RN-11: se llama al confirmarse la entrega o realizarse la experiencia. */
  habilitar(fecha = new Date()) { if (this.estado === 'PENDIENTE') this.elegibleDesde ??= fecha; }
  esLiquidable() { return this.estado === 'PENDIENTE' && !!this.elegibleDesde && !this.liquidacionId; }
  anular() {
    if (this.estado === 'LIQUIDADA') throw regla('RN-11', 'COMISION_LIQUIDADA', 'La comisión ya fue liquidada.');
    this.estado = 'ANULADA';
  }
}

export class Liquidacion {
  id: string; artesanoId: string; periodoDesde: string; periodoHasta: string;
  montoBruto: number; montoComision: number; montoArtesano: number;
  estado: 'PENDIENTE_PAGO' | 'PAGADA' | 'PAGO_OBSERVADO';
  referenciaPago?: string | null; fechaPago?: Date | null; ejecutadaPor: string; creadoEn: Date;

  /** RN-11: consolida solo comisiones liquidables del mismo artesano. */
  ejecutar(comisiones: Comision[]) {
    if (!comisiones.length) throw regla('RN-11', 'NADA_QUE_LIQUIDAR', 'No hay comisiones disponibles para liquidar en ese periodo.');
    if (comisiones.some((c) => !c.esLiquidable() || c.artesanoId !== this.artesanoId)) {
      throw regla('RN-11', 'COMISION_NO_LIQUIDABLE', 'Hay operaciones sin entrega confirmada o ya liquidadas.');
    }
    this.montoBruto = sumar(comisiones.map((c) => c.base));
    this.montoComision = sumar(comisiones.map((c) => c.monto));
    this.montoArtesano = sumar(comisiones.map((c) => c.netoArtesano));
    this.estado = 'PENDIENTE_PAGO';
  }
  registrarPago(referencia: string) {
    if (this.estado === 'PAGADA') throw regla('RN-11', 'YA_PAGADA', 'La liquidación ya está pagada.');
    this.estado = 'PAGADA';
    this.referenciaPago = referencia;
    this.fechaPago = new Date();
  }
}
