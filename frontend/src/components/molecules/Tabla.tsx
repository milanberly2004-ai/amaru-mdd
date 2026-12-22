import type { ReactNode } from 'react';

export function Tabla({ titulo, columnas, filas }: { titulo: string; columnas: string[]; filas: { id: string; celdas: ReactNode[] }[] }) {
  return (
    <div className="overflow-x-auto rounded border border-arena bg-white" tabIndex={0} role="region" aria-label={titulo}>
      <table className="w-full min-w-2xl text-base">
        <caption className="sr-only">{titulo}</caption>
        <thead className="bg-arena/60"><tr>{columnas.map((c) => <th key={c} scope="col" className="px-3 py-2">{c}</th>)}</tr></thead>
        <tbody>{filas.map((f) => <tr key={f.id} className="border-t border-arena align-top">{f.celdas.map((c, i) => <td key={i} className="px-3 py-2.5">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
