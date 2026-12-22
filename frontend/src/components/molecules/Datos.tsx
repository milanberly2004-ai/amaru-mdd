import type { ReactNode } from 'react';

export function Datos({ pares }: { pares: [string, ReactNode][] }) {
  return <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5">{pares.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => <div key={k} className="contents"><dt className="text-tinta-2">{k}</dt><dd className="break-words">{v}</dd></div>)}</dl>;
}
