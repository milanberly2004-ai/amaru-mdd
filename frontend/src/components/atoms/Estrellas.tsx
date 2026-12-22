import { T } from '../../i18n/textos';

export function Estrellas({ valor }: { valor: number }) {
  return <span role="img" aria-label={T.resenas.de5(valor)} className="tracking-wide text-terracota">{[1, 2, 3, 4, 5].map((n) => (n <= Math.round(valor) ? '★' : '☆')).join('')}</span>;
}
