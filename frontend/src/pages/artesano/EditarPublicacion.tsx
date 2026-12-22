import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Boton } from '../../components/atoms/Boton';
import { Campo } from '../../components/atoms/Campo';
import { CampoArchivo } from '../../components/atoms/CampoArchivo';
import { Icono } from '../../components/atoms/Icono';
import { Insignia } from '../../components/atoms/Insignia';
import { Estado } from '../../components/molecules/Estado';
import { Formulario } from '../../components/molecules/Formulario';
import { Nota } from '../../components/molecules/Nota';
import { useFormulario, useTitulo } from '../../hooks/base';
import { useComisionSimular, useFotoQuitar, usePerfilVer, usePublicacionGuardar, usePublicacionVer } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import { porcentaje, soles } from '../../services/formato';
import { aCuerpo, aValores, claseDe, rutaDe, type Clase } from '../../services/publicaciones';
import type { Foto, MiPerfil, MiPublicacion, Paso, TipoPublicacion } from '../../services/tipos';
import { useAvisos } from '../../store/avisos';

const t = T.publicacion;
export function NuevaPublicacion() {
  useTitulo(t.nueva);
  return <><h1>{t.nueva}</h1><Estado consulta={usePerfilVer()}>{(p) => <Editor perfil={p} />}</Estado></>;
}
export function EditarPublicacion() {
  const { tipo = 'productos', id } = useParams();
  useTitulo(t.editar);
  const ficha = usePublicacionVer(tipo as TipoPublicacion, id);
  return <><h1>{t.editar}</h1><Estado consulta={usePerfilVer()}>{(p) => <Estado consulta={ficha}>{(d) => <Editor key={d.id} perfil={p} previa={d} clase0={claseDe(tipo as TipoPublicacion, d)} />}</Estado>}</Estado></>;
}
function Editor({ perfil, previa, clase0 = 'FISICO' }: { perfil: MiPerfil; previa?: MiPublicacion; clase0?: Clase }) {
  const ir = useNavigate();
  const avisar = useAvisos((s) => s.mostrar);
  const [clase, setClase] = useState<Clase>(clase0);
  const [id, setId] = useState(previa?.id);
  const [fotos, setFotos] = useState<Foto[]>(previa?.fotos ?? []);
  const [nuevas, setNuevas] = useState<File[]>([]);
  const [digital, setDigital] = useState<File | null>(null);
  const [pasos, setPasos] = useState<Paso[]>(previa?.itinerario?.length ? previa.itinerario : [{ hora: '', actividad: '' }]);
  const guardar = usePublicacionGuardar(), quitar = useFotoQuitar();
  const f = useFormulario(aValores(previa), guardar.error);
  const comision = useComisionSimular(f.valores.precio).datos;
  const vistas = useMemo(() => nuevas.map((x) => URL.createObjectURL(x)), [nuevas]);
  useEffect(() => () => vistas.forEach((v) => URL.revokeObjectURL(v)), [vistas]);
  if (perfil.estado !== 'VERIFICADO') return <Nota>{T.panelArtesano.textoEstado[perfil.estado]}</Nota>;
  const tipo = rutaDe(clase), exp = clase === 'EXPERIENCIA', campos = guardar.error?.campos ?? {};
  const enviar = async (aRevision: boolean) => {
    const r = await guardar.ejecutar({ tipo, id, cuerpo: aCuerpo(clase, f.valores, pasos, perfil.comunidad.id, !id), fotos: nuevas, digital, enviar: aRevision, alCrear: setId, alSubir: (x) => { setFotos(x); setNuevas([]); } });
    if (!r.ok) return;
    avisar(aRevision ? T.panelArtesano.enviada : t.guardado);
    ir('/artesano/publicaciones');
  };
  const enRevisable = !previa || ['BORRADOR', 'PENDIENTE_CORRECCION', 'DESPUBLICADO'].includes(previa.estado);
  const num = (k: string, etiqueta: string, extra = {}) => <Campo etiqueta={etiqueta} tipo="number" min={0} {...extra} {...f.campo(k)} />;
  return (
    <Formulario error={guardar.error} onEnviar={() => enviar(false)} className="max-w-3xl space-y-10">
      {previa && <div className="space-y-3"><Insignia estado={previa.estado} />{previa.observacion && <Nota tono="error" titulo={`${T.panelArtesano.observacion}: ${previa.observacion}`} />}{previa.estado === 'PUBLICADO' && <Nota>{t.aviso}</Nota>}</div>}
      {!previa && <fieldset disabled={!!id}><legend className="mb-3 font-serif text-2xl">{t.que}</legend><div className="grid gap-3 sm:grid-cols-3">{(Object.keys(t.clases) as Clase[]).map((c) => <label key={c} className="flex cursor-pointer gap-3 rounded border border-tinta-2 bg-white p-4 has-checked:border-2 has-checked:border-terracota"><input type="radio" name="clase" checked={clase === c} onChange={() => setClase(c)} className="mt-1 size-5 shrink-0 accent-terracota" /><span><span className="block font-semibold">{t.clases[c][0]}</span>{t.clases[c][1]}</span></label>)}</div></fieldset>}
      <fieldset className="space-y-5"><legend className="mb-3 font-serif text-2xl">{t.datos}</legend>
        <p className="text-tinta-2">{t.origen(`${perfil.comunidad.nombre} (${perfil.comunidad.pueblo})`)}</p>
        <div className="grid gap-5 sm:grid-cols-2"><Campo etiqueta={t.nombre} requerido maxLength={150} {...f.campo('nombre')} /><Campo etiqueta={t.categoria} requerido maxLength={60} sugerencias={t.categorias[tipo]} {...f.campo('categoria')} /><Campo etiqueta={t.material} maxLength={120} {...f.campo('material')} /><Campo etiqueta={t.tecnica} maxLength={120} {...f.campo('tecnica')} /></div>
        <Campo etiqueta={t.descripcion} filas={4} maxLength={5000} {...f.campo('descripcion')} /><Campo etiqueta={t.historia} ayuda={t.historiaAyuda} filas={3} maxLength={5000} {...f.campo('historia')} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo etiqueta={exp ? t.precioPersona : t.precio} requerido tipo="number" inputMode="decimal" paso="0.01" min={1} ayuda={comision && Number(f.valores.precio) > 0 ? t.comision(porcentaje(comision.tasa), soles(comision.monto), soles(comision.netoArtesano)) : t.precioAyuda} {...f.campo('precio')} />
          {clase === 'FISICO' && <>{num('stock', t.stock)}<Campo etiqueta={t.dimensiones} maxLength={120} {...f.campo('dimensiones')} />{num('pesoGramos', t.peso, { min: 1 })}</>}
          {exp && <>{num('aforo', t.aforo, { requerido: true, min: 1, ayuda: t.aforoAyuda })}{num('duracionMinutos', t.duracion, { requerido: true, min: 15 })}<Campo etiqueta={t.encuentro} maxLength={200} {...f.campo('puntoEncuentro')} /><Campo etiqueta={t.incluye} filas={2} {...f.campo('incluye')} /><Campo etiqueta={t.noIncluye} filas={2} {...f.campo('noIncluye')} /><Campo etiqueta={t.requisitos} filas={2} {...f.campo('requisitos')} /></>}
        </div>
      </fieldset>
      {exp && <fieldset className="space-y-3"><legend className="mb-3 font-serif text-2xl">{t.itinerario}</legend>
        {pasos.map((p, i) => { const poner = (d: Partial<Paso>) => setPasos(pasos.map((x, k) => (k === i ? { ...x, ...d } : x))); return <div key={i} className="grid grid-cols-[8.5rem_1fr_auto] items-end gap-3"><Campo etiqueta={t.hora} tipo="time" name={`hora${i}`} value={p.hora} onChange={(e) => poner({ hora: e.target.value })} /><Campo etiqueta={t.actividad} name={`actividad${i}`} maxLength={300} value={p.actividad} onChange={(e) => poner({ actividad: e.target.value })} /><button type="button" aria-label={t.quitarPaso} onClick={() => setPasos(pasos.filter((_, k) => k !== i))} className="grid size-11 place-items-center rounded hover:bg-arena"><Icono n="cerrar" className="size-5" /></button></div>; })}
        <Boton variante="borde" onClick={() => setPasos([...pasos, { hora: '', actividad: '' }])}>{t.agregarPaso}</Boton></fieldset>}
      <fieldset className="space-y-4"><legend className="mb-3 font-serif text-2xl">{t.fotos}</legend>
        {(fotos.length > 0 || vistas.length > 0) && <ul className="flex flex-wrap gap-3">{fotos.map((x, i) => <li key={x.id} className="relative"><img src={x.url} alt={x.textoAlt ?? ''} className="h-32 w-28 rounded object-cover" /><button type="button" disabled={quitar.enCurso} aria-label={t.quitarFoto(i + 1)} className="absolute right-0 top-0 grid size-9 place-items-center rounded bg-crema/95" onClick={async () => { if ((await quitar.ejecutar(tipo, id!, x.id)).ok) setFotos(fotos.filter((y) => y.id !== x.id)); }}><Icono n="cerrar" className="size-4" /></button></li>)}
          {vistas.map((v, i) => <li key={v} className="relative"><img src={v} alt="" className="h-32 w-28 rounded border-2 border-dashed border-dorado object-cover" /><button type="button" aria-label={t.quitarFoto(fotos.length + i + 1)} className="absolute right-0 top-0 grid size-9 place-items-center rounded bg-crema/95" onClick={() => setNuevas(nuevas.filter((_, k) => k !== i))}><Icono n="cerrar" className="size-4" /></button></li>)}</ul>}
        {nuevas.length > 0 && <p role="status">{t.porSubir(nuevas.length)}</p>}{quitar.error && <Nota tono="error" titulo={quitar.error.message} />}
        <CampoArchivo etiqueta={t.elegirFotos} ayuda={t.fotosAyuda} acepta="image/jpeg,image/png,image/webp" multiple error={fotos.length + nuevas.length < 3 ? campos.fotos : undefined} onArchivos={(a) => setNuevas([...nuevas, ...a])} />
        {clase === 'DIGITAL' && <CampoArchivo etiqueta={t.archivo} ayuda={previa?.archivoDigitalUrl ? t.archivoListo : t.archivoAyuda} acepta="application/pdf,image/*" error={campos.archivoDigital ?? campos.archivoDigitalUrl} onArchivos={([a]) => setDigital(a ?? null)} />}
      </fieldset>
      <div className="flex flex-wrap gap-3">{enRevisable && <Boton ocupado={guardar.enCurso} onClick={(e) => { if (e.currentTarget.form!.reportValidity()) void enviar(true); }}>{t.enviar}</Boton>}<Boton type="submit" variante={enRevisable ? 'borde' : 'primario'} ocupado={guardar.enCurso}>{t.borrador}</Boton></div>
    </Formulario>
  );
}
