import { Link, useParams } from 'react-router';
import { Cenefa } from '../../components/atoms/Cenefa';
import { Estado } from '../../components/molecules/Estado';
import { Migas } from '../../components/molecules/Migas';
import { Publicaciones } from '../../components/organisms/Publicaciones';
import { useTitulo } from '../../hooks/base';
import { useCatalogoListar, useComunidadVer } from '../../hooks/catalogo';
import { T } from '../../i18n/textos';

const t = T.comunidades;
export function ComunidadDetalle() {
  const { id = '' } = useParams();
  const c = useComunidadVer(id);
  const productos = useCatalogoListar('productos', `comunidad=${id}`), experiencias = useCatalogoListar('experiencias', `comunidad=${id}`);
  useTitulo(c.datos?.nombre);
  return <Estado consulta={c}>{(d) => (
    <div className="space-y-12">
      <Migas pasos={[[t.titulo, '/comunidades']]} actual={d.nombre} />
      <div className="rounded bg-selva px-6 pt-10 text-white lg:px-10"><h1>{d.nombre}</h1><p className="mt-1">{t.pueblo} {d.pueblo}, {d.region}</p><p className="mt-5 max-w-prose text-lg">{d.historia}</p><Cenefa className="mt-8 h-5 text-dorado" /></div>
      {d.listaArtesanos.length > 0 && <section><h2 className="mb-4">{t.artesanos}</h2><ul className="flex flex-wrap gap-3">{d.listaArtesanos.map((a) => <li key={a.id}><Link to={`/artesanos/${a.id}`} className="block rounded border border-dorado px-5 py-3 hover:bg-arena/60"><span className="block font-semibold">{a.nombre}</span>{a.especialidad}</Link></li>)}</ul></section>}
      <Publicaciones productos={productos.datos?.items} experiencias={experiencias.datos?.items} titulos={[t.artesanias, t.experiencias]} nada={t.nada} />
    </div>
  )}</Estado>;
}
