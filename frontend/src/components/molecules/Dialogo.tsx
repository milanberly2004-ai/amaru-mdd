import { useEffect, useRef, type ReactNode } from 'react';
import { T } from '../../i18n/textos';
import { Icono } from '../atoms/Icono';

export function Dialogo({ titulo, abierto, onCerrar, children, lateral }: { titulo: string; abierto: boolean; onCerrar(): void; children: ReactNode; lateral?: 'izquierda' | 'derecha' }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (abierto && !d.open) d.showModal(); if (!abierto && d.open) d.close(); }, [abierto]);
  const forma = lateral ? `m-0 h-dvh max-h-none w-full max-w-md ${lateral === 'derecha' ? 'ml-auto' : 'mr-auto'}` : 'max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl rounded-lg';
  return (
    <dialog ref={ref} onClose={onCerrar} onClick={(e) => e.target === ref.current && onCerrar()} aria-label={titulo} className={`bg-crema p-0 ${forma}`}>
      {abierto && <div className="flex min-h-full flex-col p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-4"><h2 className="text-2xl!">{titulo}</h2><button type="button" onClick={onCerrar} aria-label={T.acciones.cerrar} className="grid size-11 shrink-0 place-items-center rounded hover:bg-arena"><Icono n="cerrar" /></button></div>
        {children}
      </div>}
    </dialog>
  );
}
