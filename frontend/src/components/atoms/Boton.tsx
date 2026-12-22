import type { ButtonHTMLAttributes } from 'react';

const BASE = 'inline-flex min-h-11 items-center justify-center gap-2 rounded px-5 py-2 text-center font-semibold transition-colors disabled:opacity-55';
const VARIANTES = {
  primario: 'bg-terracota text-white hover:bg-terracota-osc',
  borde: 'border border-tinta bg-transparent text-tinta hover:bg-arena',
  claro: 'bg-crema text-terracota hover:bg-arena',
  texto: 'px-2! text-terracota underline underline-offset-4 hover:text-terracota-osc',
};
export type Variante = keyof typeof VARIANTES;
export const claseBoton = (v: Variante = 'primario', extra = '') => `${BASE} ${VARIANTES[v]} ${extra}`;
export function Boton({ variante, ocupado, className, children, disabled, ...r }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; ocupado?: boolean }) {
  return (
    <button type="button" {...r} disabled={disabled || ocupado} aria-busy={ocupado || undefined} className={claseBoton(variante, className)}>
      {ocupado && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}
