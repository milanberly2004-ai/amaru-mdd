const TRAZOS = {
  buscar: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l5 5', cuenta: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21c1-5 4-7 8-7s7 2 8 7', bolsa: 'M5 8h14l1 13H4L5 8ZM9 8V6a3 3 0 0 1 6 0v2',
  menu: 'M4 7h16M4 12h16M4 17h16', cerrar: 'M6 6l12 12M18 6 6 18', izquierda: 'M15 5l-7 7 7 7', derecha: 'M9 5l7 7-7 7', mas: 'M12 5v14M5 12h14', menos: 'M5 12h14', listo: 'M5 13l4 4L19 7',
  alerta: 'M12 4 2.500 20h19L12 4ZM12 10v5M12 17.500v.1', origen: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11ZM12 7.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5Z', mano: 'M7 12V6.500a1.500 1.500 0 0 1 3 0V11V4.500a1.500 1.500 0 0 1 3 0V11V5.500a1.500 1.500 0 0 1 3 0V12V8.500a1.500 1.500 0 0 1 3 0V15c0 4-3 6-6.500 6S7 19 4 14.500a1.500 1.500 0 0 1 3-2.500Z',
  caja: 'M3 8l9-5 9 5v9l-9 5-9-5V8ZM3 8l9 5 9-5M12 13v9', filtro: 'M4 6h16M7 12h10M10 18h4',
};
export type NombreIcono = keyof typeof TRAZOS;
export function Icono({ n, className = 'size-6' }: { n: NombreIcono; className?: string }) {
  return <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={TRAZOS[n]} /></svg>;
}
