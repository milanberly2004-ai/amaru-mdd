import { T } from '../../i18n/textos';

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 48 30" className="hidden h-7 w-11 text-terracota xs:block" aria-hidden><path d="M3 22c7 0 7-16 14-16s7 16 14 16 6-10 10-10" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /><circle cx="43" cy="11" r="4" fill="var(--color-dorado)" /></svg>
      <span className="leading-none"><span className="block font-serif text-2xl font-semibold">{T.marca}</span><span className="mt-1 hidden text-sm text-tinta-2 sm:block">{T.lugar}</span></span>
    </span>
  );
}
