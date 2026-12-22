import { ETIQUETAS } from '../../i18n/textos';

const TONOS: Record<string, string> = {
  ok: 'bg-selva text-white', espera: 'bg-arena text-tinta', atencion: 'bg-terracota text-white', apagado: 'border border-tinta-2 text-tinta-2',
};
const POR_ESTADO: Record<string, keyof typeof TONOS> = {
  PUBLICADO: 'ok', VERIFICADO: 'ok', ENTREGADO: 'ok', CONFIRMADA: 'ok', REALIZADA: 'ok', VIGENTE: 'ok', PAGADA: 'ok', LIQUIDADA: 'ok', PUBLICADA: 'ok', PAGADO: 'ok',
  PENDIENTE_CORRECCION: 'atencion', OBSERVADO: 'atencion', INCIDENCIA: 'atencion', PAGO_OBSERVADO: 'atencion', EN_RIESGO: 'atencion', VENCIDO: 'atencion',
  CANCELADO: 'apagado', CANCELADA: 'apagado', DESPUBLICADO: 'apagado', RETIRADO: 'apagado', ANULADA: 'apagado', OCULTA: 'apagado', BORRADOR: 'apagado',
};
export function Insignia({ estado }: { estado: string }) {
  return <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-sm font-semibold ${TONOS[POR_ESTADO[estado] ?? 'espera']}`}>{ETIQUETAS[estado] ?? estado}</span>;
}
