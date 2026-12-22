import { regla } from './errores';

export const MIN_FOTOGRAFIAS = 3; // RNF-12

export type Rol = 'ARTESANO' | 'COMPRADOR' | 'COORDINADOR' | 'ADMINISTRADOR';

export interface PoliticaCancelacion {
  horasTotal: number;
  horasParcial: number;
  porcentajeParcial: number;
}

/** Redondeo a céntimos, sin arrastrar el error binario de los decimales. */
export const redondear = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const sumar = (valores: number[]) =>
  valores.reduce((total, v) => total + Math.round(v * 100), 0) / 100;

/** RN-02: solo compradores autenticados compran y reservan. */
export function exigirComprador(rol?: Rol) {
  if (rol !== 'COMPRADOR') {
    throw regla('RN-02', 'SOLO_COMPRADORES', 'Solo una cuenta de comprador puede comprar o reservar.');
  }
}

/** RN-07: porcentaje a devolver según las horas que faltan para la experiencia. */
export function porcentajeReembolso(horas: number, p: PoliticaCancelacion): number {
  if (horas > p.horasTotal) return 100;
  if (horas >= p.horasParcial) return p.porcentajeParcial;
  return 0;
}

const DIA = 86_400_000;
/** Fecha (AAAA-MM-DD) en hora de Lima, que no tiene horario de verano. */
export const fechaLima = (d: Date) => new Date(d.getTime() - 5 * 3_600_000).toISOString().slice(0, 10);

/** RN-09: suma días hábiles sin contar el día inicial, fines de semana ni feriados. */
export function sumarDiasHabiles(desde: Date, dias: number, feriados: ReadonlySet<string>): string {
  let t = Date.parse(`${fechaLima(desde)}T00:00:00Z`);
  for (let restantes = dias; restantes > 0; ) {
    t += DIA;
    const dia = new Date(t);
    const finDeSemana = dia.getUTCDay() === 0 || dia.getUTCDay() === 6;
    if (!finDeSemana && !feriados.has(dia.toISOString().slice(0, 10))) restantes--;
  }
  return new Date(t).toISOString().slice(0, 10);
}
