import { T } from '../../i18n/textos';
import type { Tarjeta } from '../../services/tipos';
import { TarjetaPublicacion } from '../molecules/TarjetaPublicacion';

export function Publicaciones({ productos, experiencias, titulos, nada }: { productos?: Tarjeta[]; experiencias?: Tarjeta[]; titulos: [string, string]; nada: string }) {
  if (!productos || !experiencias) return <p role="status">{T.cargando}</p>;
  if (!productos.length && !experiencias.length) return <p>{nada}</p>;
  const grupo = (titulo: string, tipo: 'productos' | 'experiencias', lista: Tarjeta[]) => lista.length > 0 && <section><h2 className="mb-5">{titulo}</h2><div className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">{lista.map((p) => <TarjetaPublicacion key={p.id} p={p} tipo={tipo} />)}</div></section>;
  return <div className="space-y-12">{grupo(titulos[0], 'productos', productos)}{grupo(titulos[1], 'experiencias', experiencias)}</div>;
}
