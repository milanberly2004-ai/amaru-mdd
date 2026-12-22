import { T } from '../../i18n/textos';
import { dolares, soles } from '../../services/formato';

/** Con tipoCambio añade la referencia en dólares; el cobro siempre es en soles. */
export function Precio({ monto, tipoCambio, className = '' }: { monto: number; tipoCambio?: number; className?: string }) {
  return <span className={`font-semibold tabular-nums ${className}`}>{soles(monto)}{tipoCambio && <span className="ml-2 text-base font-normal text-tinta-2">{T.precio.aproximado} {dolares(monto, tipoCambio)}</span>}</span>;
}
