import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { T } from '../../i18n/textos';
import { fecha } from '../../services/formato';
import type { Ficha, Tarjeta, TipoPublicacion } from '../../services/tipos';
import { Cenefa } from '../atoms/Cenefa';
import { Estrellas } from '../atoms/Estrellas';
import { Precio } from '../atoms/Precio';
import { Migas } from '../molecules/Migas';
import { TarjetaPublicacion } from '../molecules/TarjetaPublicacion';

const t = T.ficha;
/** Estructura común de pieza y experiencia: galería, panel de compra, origen y reseñas. */
export function FichaBase({ p, tipo, relacionadas, tipoCambio, compra, detalle }: { p: Ficha; tipo: TipoPublicacion; relacionadas: Tarjeta[]; tipoCambio?: number; compra: ReactNode; detalle: ReactNode }) {
  const seccion = tipo === 'productos' ? ['/artesanias', T.nav.artesanias] : ['/experiencias', T.nav.experiencias];
  return (
    <>
      <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[3fr_2fr]">
        <ul tabIndex={0} className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 lg:mx-0 lg:grid lg:grid-cols-2 lg:content-start lg:gap-3 lg:px-0" aria-label={T.publicacion.fotos}>
          {p.fotos.map((f, i) => <li key={f.id} className={`w-[85vw] shrink-0 snap-center sm:w-[60vw] lg:w-auto ${i === 2 ? 'lg:col-span-2' : ''}`}><img src={f.url} alt={f.textoAlt ?? `${p.nombre}, ${t.foto(i + 1)}`} className={`w-full rounded object-cover ${i === 2 ? 'aspect-4/5 lg:aspect-3/2' : 'aspect-4/5'}`} /></li>)}
        </ul>
        <div className="space-y-5 lg:sticky lg:top-5 lg:self-start">
          <Migas pasos={[[T.nav.portada, '/'], [seccion[1], seccion[0]]]} actual={p.nombre} />
          <div><p className="text-tinta-2"><Link to={`/artesanos/${p.artesano.id}`} className="underline underline-offset-4">{p.artesano.nombre}</Link>, {p.comunidad.nombre}</p><h1 className="mt-1">{p.nombre}</h1></div>
          <p><Precio monto={p.precio} tipoCambio={tipoCambio} className="text-2xl" />{tipo === 'experiencias' && ` ${T.experiencia.porPersona}`}</p>
          {p.valoracion.total > 0 && <a href="#resenas" className="inline-flex min-h-9 items-center gap-2"><Estrellas valor={p.valoracion.promedio!} /><span className="underline underline-offset-4">{T.resenas.total(p.valoracion.total)}</span></a>}
          {compra}
        </div>
      </div>
      <div className="mt-14 grid gap-x-12 gap-y-10 lg:grid-cols-[3fr_2fr]">
        <div className="max-w-prose space-y-8"><p className="whitespace-pre-line text-xl leading-relaxed">{p.descripcion}</p>{detalle}{p.historia && <section><h2 className="mb-2 text-2xl!">{t.historia}</h2><p className="whitespace-pre-line">{p.historia}</p></section>}</div>
        <section className="self-start rounded bg-arena/60 p-6"><h2 className="text-2xl!">{tipo === 'productos' ? t.artesano : t.guia}</h2><p className="mt-3 text-lg font-semibold">{p.artesano.nombre}</p><p>{[p.artesanoEspecialidad, `${p.comunidad.nombre}, ${T.comunidades.pueblo.toLowerCase()} ${p.comunidad.pueblo}`].filter(Boolean).join('. ')}</p>{p.artesanoBiografia && <p className="mt-3">{p.artesanoBiografia}</p>}<Link to={`/artesanos/${p.artesano.id}`} className="mt-3 inline-block py-1 underline underline-offset-4">{t.verArtesano(p.artesano.nombre)}</Link></section>
      </div>
      <Cenefa className="my-14 h-5 text-dorado" />
      <section id="resenas"><h2>{t.resenas}</h2>
        {p.resenas.length ? <ul className="mt-5 grid gap-4 md:grid-cols-2">{p.resenas.map((r) => <li key={r.id} className="rounded border border-arena bg-white p-5"><Estrellas valor={r.valoracion} /><p className="mt-2 whitespace-pre-line break-words">{r.comentario}</p><p className="mt-2 text-base text-tinta-2">{r.autor}, {fecha(r.creadoEn)}</p></li>)}</ul> : <p className="mt-3 text-tinta-2">{t.sinResenas}</p>}
      </section>
      {relacionadas.length > 0 && <section className="mt-14"><h2 className="mb-6">{t.relacionadas}</h2><div className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">{relacionadas.slice(0, 4).map((r) => <TarjetaPublicacion key={r.id} p={r} tipo={tipo} />)}</div></section>}
    </>
  );
}
