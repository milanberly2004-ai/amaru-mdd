import { useState } from 'react';
import { T } from '../../i18n/textos';
import { fecha as enTexto, hoyLima } from '../../services/formato';
import type { Cupo } from '../../services/tipos';
import { Icono } from '../atoms/Icono';

const DIAS = T.calendario.dias;
const celdas = (mes: string) => {
  const [a, m] = mes.split('-').map(Number);
  const vacias = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
  return [...Array<null>(vacias).fill(null), ...Array.from({ length: new Date(Date.UTC(a, m, 0)).getUTCDate() }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`)];
};
const mover = (mes: string, n: number) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7); };

/** En modo gestión se eligen varias fechas futuras; en modo reserva, una con cupos. */
export function Calendario({ cupos, elegidas, onElegir, gestion }: { cupos: Cupo[]; elegidas: string[]; onElegir(fecha: string): void; gestion?: boolean }) {
  const hoy = hoyLima();
  const porFecha = new Map(cupos.map((c) => [c.fecha, c]));
  const primero = (gestion ? hoy : cupos.find((c) => c.disponible)?.fecha ?? hoy).slice(0, 7);
  const ultimo = gestion ? mover(hoy.slice(0, 7), 6) : (cupos.at(-1)?.fecha ?? hoy).slice(0, 7);
  const [mes, setMes] = useState((elegidas[0] ?? primero).slice(0, 7));
  const flecha = 'grid size-11 place-items-center rounded hover:bg-arena disabled:opacity-30';
  return (
    <div>
      <div className="flex items-center justify-between">
        <button type="button" className={flecha} disabled={mes <= hoy.slice(0, 7)} onClick={() => setMes(mover(mes, -1))} aria-label={T.calendario.anterior}><Icono n="izquierda" /></button>
        <p aria-live="polite" className="font-serif text-lg first-letter:uppercase">{new Date(`${mes}-15`).toLocaleDateString('es-PE', { month: 'long', year: 'numeric' })}</p>
        <button type="button" className={flecha} disabled={mes >= ultimo} onClick={() => setMes(mover(mes, 1))} aria-label={T.calendario.siguiente}><Icono n="derecha" /></button>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center">
        {DIAS.map((d) => <span key={d} aria-hidden className="text-sm text-tinta-2">{d}</span>)}
        {celdas(mes).map((f, i) => {
          if (!f) return <span key={`v${i}`} />;
          const c = porFecha.get(f);
          const activa = gestion ? f >= hoy : !!c?.disponible;
          const elegida = elegidas.includes(f);
          const nota = !c ? T.calendario.sinFecha : !c.habilitado ? T.calendario.cerrada : c.cuposLibres ? T.calendario.libres(c.cuposLibres) : T.calendario.agotada;
          return (
            <button key={f} type="button" disabled={!activa} aria-pressed={elegida} onClick={() => onElegir(f)}
              className={`relative flex min-h-12 flex-col items-center justify-center rounded leading-tight ${elegida ? 'bg-terracota text-white' : activa ? (c ? 'bg-arena hover:bg-dorado/50' : 'border border-arena hover:bg-arena') : 'text-tinta-2/70'}`}>
              <span className="sr-only">{`${enTexto(f)}: ${nota}`}</span>
              <span aria-hidden className={activa ? 'font-semibold' : ''}>{Number(f.slice(8))}</span>
              {c && f >= hoy && <span aria-hidden className="text-xs">{c.habilitado ? (gestion ? `${c.cuposLibres}/${c.cuposTotales}` : c.cuposLibres || '–') : '×'}</span>}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-base text-tinta-2">{gestion ? T.calendario.leyendaGestion : T.calendario.leyenda}</p>
    </div>
  );
}
