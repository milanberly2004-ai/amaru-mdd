import { T } from '../../i18n/textos';
import { Icono } from '../atoms/Icono';

export function Cantidad({ valor, max, min = 1, onCambio, etiqueta, ocupado }: { valor: number; max: number; min?: number; onCambio(n: number): void; etiqueta: string; ocupado?: boolean }) {
  const boton = 'grid size-11 place-items-center rounded hover:bg-arena disabled:opacity-35';
  return (
    <div role="group" aria-label={etiqueta} className="inline-flex items-center rounded border border-tinta-2">
      <button type="button" className={boton} disabled={ocupado || valor <= min} onClick={() => onCambio(valor - 1)} aria-label={T.acciones.quitarUno}><Icono n="menos" className="size-4" /></button>
      <output className="min-w-8 text-center font-semibold tabular-nums">{valor}</output>
      <button type="button" className={boton} disabled={ocupado || valor >= max} onClick={() => onCambio(valor + 1)} aria-label={T.acciones.agregarUno}><Icono n="mas" className="size-4" /></button>
    </div>
  );
}
