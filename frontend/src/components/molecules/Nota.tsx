import type { ReactNode } from 'react';
import { Icono } from '../atoms/Icono';

export function Nota({ tono = 'info', titulo, children }: { tono?: 'info' | 'error' | 'ok'; titulo?: string; children?: ReactNode }) {
  const estilo = { info: 'bg-arena/60', error: 'border-2 border-error bg-white', ok: 'bg-selva text-white' }[tono];
  return (
    <div role={tono === 'error' ? 'alert' : undefined} className={`flex gap-3 rounded p-4 ${estilo}`}>
      <Icono n={tono === 'ok' ? 'listo' : 'alerta'} className={`mt-0.5 size-5 ${tono === 'error' ? 'text-error' : ''}`} />
      <div className="min-w-0 space-y-2">{titulo && <p className="font-semibold">{titulo}</p>}{children}</div>
    </div>
  );
}
