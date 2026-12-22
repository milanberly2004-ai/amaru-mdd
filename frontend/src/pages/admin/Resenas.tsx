import { Boton } from '../../components/atoms/Boton';
import { Estrellas } from '../../components/atoms/Estrellas';
import { Insignia } from '../../components/atoms/Insignia';
import { Estado } from '../../components/molecules/Estado';
import { Nota } from '../../components/molecules/Nota';
import { useTitulo } from '../../hooks/base';
import { useResenaModerables, useResenaModerar } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import { fecha } from '../../services/formato';
import { useAvisos } from '../../store/avisos';

const t = T.admin;
export function Resenas() {
  useTitulo(t.resenas);
  const consulta = useResenaModerables(), moderar = useResenaModerar();
  const avisar = useAvisos((s) => s.mostrar);
  return (
    <><h1>{t.resenas}</h1>{moderar.error && <Nota tono="error" titulo={moderar.error.message} />}
      <Estado consulta={consulta} vacio={t.sinResenas}>{(d) => <ul className="space-y-3">{d.map((r) => <li key={r.id} className="space-y-2 rounded border border-arena bg-white p-5"><div className="flex flex-wrap items-center gap-3"><Estrellas valor={r.valoracion} /><b>{r.sobre}</b><Insignia estado={r.estado} /></div><p className="break-words">{r.comentario}</p><p className="text-tinta-2">{r.autor}, {fecha(r.creadoEn)}</p><Boton variante="borde" ocupado={moderar.enCurso} onClick={async () => { if ((await moderar.ejecutar(r.id, r.estado === 'PUBLICADA' ? 'OCULTA' : 'PUBLICADA')).ok) { avisar(t.moderada); consulta.recargar(); } }}>{r.estado === 'PUBLICADA' ? t.ocultar : t.mostrar}</Boton></li>)}</ul>}</Estado></>
  );
}
