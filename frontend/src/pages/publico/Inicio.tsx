import { Link } from 'react-router';
import { claseBoton } from '../../components/atoms/Boton';
import { Cenefa } from '../../components/atoms/Cenefa';
import { Icono } from '../../components/atoms/Icono';
import { Estado } from '../../components/molecules/Estado';
import { TarjetaPublicacion } from '../../components/molecules/TarjetaPublicacion';
import { useTitulo } from '../../hooks/base';
import { useCatalogoListar, useComunidadListar } from '../../hooks/catalogo';
import { T } from '../../i18n/textos';

const Mosaico = ({ a, img, titulo, nota, className = '' }: { a: string; img: string; titulo: string; nota: string; className?: string }) => (
  <Link to={a} className={`group relative min-h-64 overflow-hidden rounded bg-selva max-lg:w-[72vw] max-lg:shrink-0 max-lg:snap-start sm:max-lg:w-[44vw] ${className}`}>
    <img src={img} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-103" />
    <span className="absolute inset-0 bg-linear-to-t from-black/80 via-black/30 to-transparent" />
    <span className="absolute inset-x-6 bottom-5 text-white"><span className="block font-serif text-2xl lg:text-3xl">{titulo}</span><span className="mt-2 inline-flex items-center gap-2">{nota}<Icono n="derecha" className="size-4" /></span></span>
  </Link>
);
export function Inicio() {
  useTitulo();
  const t = T.inicio;
  const nuevas = useCatalogoListar('productos');
  const experiencias = useCatalogoListar('experiencias');
  const comunidades = useComunidadListar();
  const suma = (k: 'artesanos' | 'productos' | 'experiencias') => comunidades.datos?.reduce((s, c) => s + c[k], 0) ?? 0;
  return (
    <div className="space-y-16 lg:space-y-20">
      <section className="grid gap-2 lg:h-[36rem] lg:grid-cols-[2fr_1fr_1fr]">
        <div className="flex flex-col justify-center gap-5 rounded bg-terracota px-6 py-12 text-white lg:px-10">
          <h1 className="text-4xl! lg:text-6xl!">{t.titulo}</h1><p className="max-w-md text-xl">{t.texto}</p><Link to="/artesanias" className={claseBoton('claro', 'self-start')}>{t.cta}</Link>
        </div>
        <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 lg:contents">
          <Mosaico a="/experiencias" img="/semilla/pesca-1.jpg" titulo={t.experiencias} nota={t.experienciasNota} />
          <div className="contents lg:grid lg:grid-rows-2 lg:gap-2">
            <Mosaico a="/artesanias?categoria=Semillería" img="/semilla/collar-2.jpg" titulo={t.semillas} nota={t.semillasNota} />
            <Mosaico a="/artesanias?categoria=Cerámica" img="/semilla/cuenco-2.jpg" titulo={t.ceramica} nota={t.ceramicaNota} />
          </div>
        </div>
      </section>
      <section aria-labelledby="nuevas">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3"><h2 id="nuevas">{t.nuevas}</h2><Link to="/artesanias" className="underline underline-offset-4">{t.verTodas}</Link></div>
        <Estado consulta={nuevas} vacio={T.catalogo.vacio}>{(d) => <div className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">{d.items.slice(0, 4).map((p) => <TarjetaPublicacion key={p.id} p={p} tipo="productos" />)}</div>}</Estado>
      </section>
      <Cenefa />
      <ul className="grid gap-8 sm:grid-cols-3">{t.confianza.map(([icono, titulo, texto]) => <li key={titulo} className="flex gap-4"><Icono n={icono} className="size-9 text-terracota" /><div><h3>{titulo}</h3><p className="mt-1 text-tinta-2">{texto}</p></div></li>)}</ul>
      <section aria-labelledby="exp">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3"><h2 id="exp">{t.experienciasTitulo}</h2><Link to="/experiencias" className="underline underline-offset-4">{t.verExperiencias}</Link></div>
        <Estado consulta={experiencias}>{(d) => <div className="grid gap-4 md:grid-cols-2">{d.items.slice(0, 2).map((p) => (
          <Link key={p.id} to={`/experiencias/${p.id}`} className="group grid grid-cols-[2fr_3fr] overflow-hidden rounded bg-arena/60"><img src={p.fotos[0]?.url} alt="" loading="lazy" className="h-full min-h-56 w-full object-cover" /><span className="flex flex-col justify-center gap-2 p-5"><span className="font-serif text-2xl leading-tight underline-offset-4 group-hover:underline">{p.nombre}</span><span className="text-tinta-2">{p.comunidad.nombre}, {p.comunidad.pueblo}</span></span></Link>
        ))}</div>}</Estado>
      </section>
      <section className="grid items-center gap-8 rounded bg-selva px-6 py-12 text-white lg:grid-cols-2 lg:px-12">
        <div><h2>{t.quienes}</h2><p className="mt-4 max-w-prose">{t.quienesTexto}</p><Link to="/comunidades" className={claseBoton('claro', 'mt-6')}>{t.conocer}</Link></div>
        {comunidades.datos && <dl className="grid grid-cols-3 gap-4 text-center">{[[comunidades.datos.length, t.cifraComunidades], [suma('artesanos'), t.cifraArtesanos], [suma('productos') + suma('experiencias'), t.cifraPublicaciones]].map(([n, e]) => <div key={e} className="flex flex-col-reverse"><dt>{e}</dt><dd className="font-serif text-5xl">{n}</dd></div>)}</dl>}
      </section>
      <section aria-labelledby="com"><h2 id="com" className="mb-6">{t.comunidades}</h2>
        <Estado consulta={comunidades}>{(d) => <ul className="grid gap-3 sm:grid-cols-3">{d.filter((c) => c.productos + c.experiencias > 0).map((c) => <li key={c.id}><Link to={`/comunidades/${c.id}`} className="block rounded border border-dorado p-5 hover:bg-arena/60"><span className="block font-serif text-xl">{c.nombre}</span><span className="text-tinta-2">{c.pueblo}: {T.comunidades.cuenta(c.productos, c.experiencias)}</span></Link></li>)}</ul>}</Estado>
      </section>
    </div>
  );
}
