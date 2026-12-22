import { useState } from 'react';
import { Link } from 'react-router';
import { Boton, claseBoton } from '../../components/atoms/Boton';
import { Insignia } from '../../components/atoms/Insignia';
import { Dialogo } from '../../components/molecules/Dialogo';
import { Estado } from '../../components/molecules/Estado';
import { Nota } from '../../components/molecules/Nota';
import { useTitulo } from '../../hooks/base';
import { usePublicacionCambiar, usePublicacionMias } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import { soles } from '../../services/formato';
import type { MiPublicacion, TipoPublicacion } from '../../services/tipos';
import { useAvisos } from '../../store/avisos';

const t = T.panelArtesano;
function Lista({ tipo }: { tipo: TipoPublicacion }) {
  const consulta = usePublicacionMias(tipo);
  const cambiar = usePublicacionCambiar();
  const avisar = useAvisos((s) => s.mostrar);
  const [borrar, setBorrar] = useState<MiPublicacion | null>(null);
  const hacer = async (p: MiPublicacion, accion: 'publicar' | 'retirar' | 'eliminar') => { const r = await cambiar.ejecutar(tipo, p.id, accion); setBorrar(null); if (r.ok) { avisar({ publicar: t.enviada, retirar: t.retirada, eliminar: t.eliminada }[accion]); consulta.recargar(); } };
  return (
    <section><h2 className="mb-4 text-2xl!">{tipo === 'productos' ? T.nav.artesanias : T.nav.experiencias}</h2>
      {cambiar.error && <div className="mb-4"><Nota tono="error" titulo={cambiar.error.message}>{Object.values(cambiar.error.campos).map((x) => <p key={x}>{x}</p>)}</Nota></div>}
      <Estado consulta={consulta} vacio={t.vacio}>{(d) => <ul className="space-y-3">{d.map((p) => (
        <li key={p.id} className="flex flex-col gap-4 rounded border border-arena bg-white p-4 sm:flex-row">
          {p.fotos[0] ? <img src={p.fotos[0].url} alt="" className="h-28 w-24 rounded object-cover" /> : <span className="h-28 w-24 rounded bg-arena" />}
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-3"><h3>{p.nombre}</h3><Insignia estado={p.estado} /></div><p className="text-tinta-2">{soles(p.precio)}{p.tipo === 'FISICO' && `, ${t.stock.toLowerCase()} ${p.stock}`}</p>
            {p.observacion && ['PENDIENTE_CORRECCION', 'DESPUBLICADO'].includes(p.estado) && <p className="mt-2 font-semibold text-error">{t.observacion}: {p.observacion}</p>}
            <div className="mt-3 flex flex-wrap gap-2"><Link to={`/artesano/publicaciones/${tipo}/${p.id}`} className={claseBoton('borde')}>{T.acciones.editar}</Link>
              {['BORRADOR', 'PENDIENTE_CORRECCION', 'DESPUBLICADO'].includes(p.estado) && <Boton ocupado={cambiar.enCurso} onClick={() => hacer(p, 'publicar')}>{t.enviar}</Boton>}
              {['PUBLICADO', 'PENDIENTE_APROBACION'].includes(p.estado) && <Boton variante="texto" ocupado={cambiar.enCurso} onClick={() => hacer(p, 'retirar')}>{t.retirar}</Boton>}
              {p.estado === 'BORRADOR' && <Boton variante="texto" onClick={() => setBorrar(p)}>{T.acciones.eliminar}</Boton>}</div></div>
        </li>))}</ul>}</Estado>
      <Dialogo titulo={T.acciones.eliminar} abierto={!!borrar} onCerrar={() => setBorrar(null)}>{borrar && <><p className="mb-5">{t.eliminarPregunta(borrar.nombre)}</p><div className="flex gap-3"><Boton ocupado={cambiar.enCurso} onClick={() => hacer(borrar, 'eliminar')}>{T.acciones.eliminar}</Boton><Boton variante="borde" onClick={() => setBorrar(null)}>{T.acciones.volver}</Boton></div></>}</Dialogo>
    </section>
  );
}
export function MisPublicaciones() {
  useTitulo(t.publicaciones);
  return <><div className="flex flex-wrap items-center justify-between gap-4"><h1>{t.publicaciones}</h1><Link to="/artesano/nueva" className={claseBoton()}>{t.nueva}</Link></div><Lista tipo="productos" /><Lista tipo="experiencias" /></>;
}
