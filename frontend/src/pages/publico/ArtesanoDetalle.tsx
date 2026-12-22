import { Link, useParams } from 'react-router';
import { Estado } from '../../components/molecules/Estado';
import { Publicaciones } from '../../components/organisms/Publicaciones';
import { useTitulo } from '../../hooks/base';
import { useArtesanoVer, useCatalogoListar } from '../../hooks/catalogo';
import { T } from '../../i18n/textos';

export function ArtesanoDetalle() {
  const { id = '' } = useParams();
  const a = useArtesanoVer(id);
  const productos = useCatalogoListar('productos', `artesano=${id}`), experiencias = useCatalogoListar('experiencias', `artesano=${id}`);
  useTitulo(a.datos?.nombre);
  return <Estado consulta={a}>{(d) => (
    <div className="space-y-12">
      <div className="rounded bg-arena/60 px-6 py-10 lg:px-10"><h1>{d.nombre}</h1><p className="mt-1 text-lg">{d.especialidad && `${d.especialidad}. `}<Link to={`/comunidades/${d.comunidad.id}`} className="underline underline-offset-4">{d.comunidad.nombre}</Link>, {T.comunidades.pueblo.toLowerCase()} {d.comunidad.pueblo}</p>{d.biografia && <p className="mt-4 max-w-prose">{d.biografia}</p>}</div>
      <Publicaciones productos={productos.datos?.items} experiencias={experiencias.datos?.items} titulos={[T.artesano.piezas, T.artesano.experiencias]} nada={T.artesano.nada} />
    </div>
  )}</Estado>;
}
