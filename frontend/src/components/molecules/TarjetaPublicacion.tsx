import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { T } from '../../i18n/textos';
import { duracion } from '../../services/formato';
import type { Tarjeta, TipoPublicacion } from '../../services/tipos';
import { Precio } from '../atoms/Precio';

export function TarjetaPublicacion({ p, tipo, accion, tipoCambio }: { p: Tarjeta; tipo: TipoPublicacion; accion?: ReactNode; tipoCambio?: number }) {
  const [a, b] = p.fotos;
  const agotado = p.tipo === 'FISICO' && !p.stock;
  return (
    <article className="group flex flex-col">
      <div className="relative overflow-hidden rounded bg-arena">
        <Link to={tipo === 'productos' ? `/artesanias/${p.id}` : `/experiencias/${p.id}`} tabIndex={-1} aria-hidden className="block aspect-4/5">
          {a && <img src={a.url} alt="" loading="lazy" className="size-full object-cover" />}
          {b && <img src={b.url} alt="" loading="lazy" className="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100" />}
        </Link>
        {(agotado || p.tipo === 'DIGITAL') && <span className="absolute left-2 top-2 rounded bg-crema px-2 py-0.5 text-sm font-semibold">{agotado ? T.catalogo.agotado : T.catalogo.digital}</span>}
      </div>
      <h3 className="mt-3 text-lg! leading-snug"><Link to={tipo === 'productos' ? `/artesanias/${p.id}` : `/experiencias/${p.id}`} className="underline-offset-4 hover:underline">{p.nombre}</Link></h3>
      <p className="text-base text-tinta-2">{p.artesano.nombre}, {p.comunidad.nombre}</p>
      <p className="mt-1"><Precio monto={p.precio} tipoCambio={tipoCambio} />{tipo === 'experiencias' && <span className="text-base text-tinta-2"> {T.experiencia.porPersona}, {duracion(p.duracionMinutos!)}</span>}</p>
      {accion && <div className="mt-auto pt-3">{accion}</div>}
    </article>
  );
}
