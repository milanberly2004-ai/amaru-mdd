import { Boton } from '../../components/atoms/Boton';
import { Icono } from '../../components/atoms/Icono';
import { Datos } from '../../components/molecules/Datos';
import { Estado } from '../../components/molecules/Estado';
import { Nota } from '../../components/molecules/Nota';
import { Resolver } from '../../components/organisms/Resolver';
import { useTitulo } from '../../hooks/base';
import { useArchivoAbrir, useBandejaVer } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import { duracion, soles } from '../../services/formato';
import type { SolicitudPublicacion } from '../../services/tipos';
import { useAvisos } from '../../store/avisos';

const t = T.admin;
const Publicacion = ({ p, onListo }: { p: SolicitudPublicacion; onListo(m: string): void }) => (
  <li className="space-y-4 rounded border border-arena bg-white p-5">
    <h3>{p.nombre}</h3><ul className="flex gap-2 overflow-x-auto">{p.fotos.map((f) => <li key={f.id} className="shrink-0"><a href={f.url} target="_blank" rel="noreferrer"><img src={f.url} alt={f.textoAlt ?? p.nombre} className="h-40 w-32 rounded object-cover" /></a></li>)}</ul>
    <Datos pares={[[t.beneficiario, p.artesano.nombre], [T.ficha.comunidad, `${p.comunidad.nombre} (${p.comunidad.pueblo})`], [T.publicacion.categoria, p.categoria], [T.ficha.material, p.material], [T.ficha.tecnica, p.tecnica], [T.ficha.dimensiones, p.dimensiones], [T.publicacion.precio, soles(p.precio)], [T.experiencia.duracion, p.duracionMinutos && duracion(p.duracionMinutos)], [T.experiencia.aforo, p.aforo], [T.publicacion.descripcion, p.descripcion], [T.ficha.historia, p.historia], [T.experiencia.itinerario, p.itinerario?.map((x) => `${x.hora} ${x.actividad}`).join('; ')], [T.experiencia.requisitos, p.requisitos]]} />
    <ul className="space-y-1">{Object.entries(p.cumple).map(([r, ok]) => <li key={r} className={`flex items-center gap-2 ${ok ? '' : 'font-semibold text-error'}`}><Icono n={ok ? 'listo' : 'cerrar'} className="size-5" /><span className="sr-only">{ok ? t.cumple : t.noCumple}: </span>{t.reglas[r]} ({r})</li>)}</ul>
    <Resolver recurso={`publicaciones/${p.tipoPublicacion}/${p.id}`} bloqueada={Object.values(p.cumple).includes(false)} onListo={onListo} />
  </li>
);
export function Bandeja() {
  useTitulo(t.bandeja);
  const consulta = useBandejaVer(), abrir = useArchivoAbrir();
  const avisar = useAvisos((s) => s.mostrar);
  const listo = (m: string) => { avisar(m); consulta.recargar(); };
  return (
    <><h1>{t.bandeja}</h1>{abrir.error && <Nota tono="error" titulo={abrir.error.message} />}
      <Estado consulta={consulta}>{(d) => <div className="space-y-10">
        <section><h2 className="mb-4 text-2xl!">{t.artesanos}</h2>{d.artesanos.length ? <ul className="space-y-4">{d.artesanos.map((a) => (
          <li key={a.id} className="space-y-4 rounded border border-arena bg-white p-5"><h3>{a.nombre}</h3><Datos pares={[[T.ficha.comunidad, `${a.comunidad.nombre} (${a.comunidad.pueblo})`], [T.panelArtesano.especialidad, a.especialidad], [T.cuenta.correo, a.email], [T.direccion.telefono, a.telefono]]} />
            {a.documentos.length ? <div className="flex flex-wrap gap-2">{a.documentos.map((x) => <Boton key={x.id} variante="borde" ocupado={abrir.enCurso} onClick={() => abrir.ejecutar(`/admin/documentos/${x.id}`)}>{t.verDocumento}</Boton>)}</div> : <p>{t.sinDocumentos}</p>}
            {!a.consentimientoVigente && <Nota>{t.sinConsentimiento}</Nota>}<Resolver recurso={`artesanos/${a.id}`} bloqueada={!a.documentos.length} onListo={listo} /></li>))}</ul> : <p>{t.nadaArtesanos}</p>}</section>
        <section><h2 className="mb-4 text-2xl!">{t.publicaciones}</h2>{d.publicaciones.length ? <ul className="space-y-4">{d.publicaciones.map((p) => <Publicacion key={p.id} p={p} onListo={listo} />)}</ul> : <p>{t.nadaPublicaciones}</p>}</section>
      </div>}</Estado></>
  );
}
