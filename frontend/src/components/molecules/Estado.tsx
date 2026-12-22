import type { ReactNode } from 'react';
import type { Consulta } from '../../hooks/base';
import { T } from '../../i18n/textos';
import { Boton } from '../atoms/Boton';
import { Nota } from './Nota';

/** Carga, error con reintento o contenido: el mismo tratamiento en todas las páginas. */
export function Estado<D>({ consulta, children, vacio }: { consulta: Consulta<D>; children(d: D): ReactNode; vacio?: ReactNode }) {
  const { datos, error, cargando, recargar } = consulta;
  if (error && !datos) return <Nota tono="error" titulo={error.message}>{error.estado !== 404 && <Boton variante="borde" onClick={recargar} ocupado={cargando}>{T.acciones.reintentar}</Boton>}</Nota>;
  if (datos === undefined) return (
    <div role="status" className="grid grid-cols-2 gap-4 lg:grid-cols-4"><span className="sr-only">{T.cargando}</span>{[1, 2, 3, 4].map((n) => <div key={n} className="h-48 animate-pulse rounded bg-arena" />)}</div>
  );
  if (vacio && Array.isArray(datos) && !datos.length) return <p className="py-8 text-tinta-2">{vacio}</p>;
  return <div aria-busy={cargando || undefined} className={cargando ? 'opacity-60 transition-opacity' : ''}>{children(datos)}</div>;
}
