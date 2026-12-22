import { useState } from 'react';
import { Boton } from '../../components/atoms/Boton';
import { Campo } from '../../components/atoms/Campo';
import { CampoArchivo } from '../../components/atoms/CampoArchivo';
import { Insignia } from '../../components/atoms/Insignia';
import { Dialogo } from '../../components/molecules/Dialogo';
import { Estado } from '../../components/molecules/Estado';
import { Formulario } from '../../components/molecules/Formulario';
import { Nota } from '../../components/molecules/Nota';
import { useFormulario, useTitulo } from '../../hooks/base';
import { useArchivoAbrir, useConsentimientoListar, useConsentimientoRegistrar, useConsentimientoRetirar, useConsentimientoValidar } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import { fecha, hoyLima, sumarDias } from '../../services/formato';
import type { Consentimiento as Acuerdo } from '../../services/tipos';
import { useAvisos } from '../../store/avisos';

const t = T.coordinador;
export function Consentimiento() {
  useTitulo(t.consentimiento);
  const consulta = useConsentimientoListar();
  const registrar = useConsentimientoRegistrar(), validar = useConsentimientoValidar(), retirar = useConsentimientoRetirar(), abrir = useArchivoAbrir();
  const avisar = useAvisos((s) => s.mostrar);
  const f = useFormulario({ vigenteDesde: hoyLima(), vigenteHasta: sumarDias(hoyLima(), 365) }, registrar.error);
  const [archivo, setArchivo] = useState<File>();
  const [vuelta, setVuelta] = useState(0);
  const [aRetirar, setARetirar] = useState<Acuerdo | null>(null);
  const [motivo, setMotivo] = useState('');
  const listo = (m: string) => { avisar(m); consulta.recargar(); };
  const error = validar.error ?? abrir.error;
  return (
    <><div><h1>{t.consentimiento}</h1><p className="mt-2 max-w-prose">{t.cTexto}</p></div>{error && <Nota tono="error" titulo={error.message} />}
      <Estado consulta={consulta} vacio={t.sinAcuerdos}>{(d) => <ul className="space-y-3">{d.map((c) => (
        <li key={c.id} className="space-y-3 rounded border border-arena bg-white p-5"><p className="flex flex-wrap items-center gap-3 font-semibold">{t.vigencia(fecha(c.vigenteDesde), fecha(c.vigenteHasta))}<Insignia estado={c.estado === 'VIGENTE' && !c.vigente && c.vigenteHasta < hoyLima() ? 'VENCIDO' : c.estado} /></p>{c.motivoRetiro && <p>{t.motivo}: {c.motivoRetiro}</p>}
          <div className="flex flex-wrap gap-3"><Boton variante="borde" ocupado={abrir.enCurso} onClick={() => abrir.ejecutar(`/consentimientos/${c.id}/documento`)}>{t.verDocumento}</Boton>{c.estado === 'PENDIENTE' && <Boton ocupado={validar.enCurso} onClick={async () => { if ((await validar.ejecutar(c.id)).ok) listo(t.validado); }}>{t.validar}</Boton>}{c.estado === 'VIGENTE' && <Boton variante="texto" onClick={() => setARetirar(c)}>{t.retirar}</Boton>}</div></li>))}</ul>}</Estado>
      <section><h2 className="mb-4 text-2xl!">{t.registrar}</h2>
        <Formulario key={vuelta} error={registrar.error} className="max-w-xl space-y-5" onEnviar={async () => { if (archivo && (await registrar.ejecutar(f.valores, archivo)).ok) { setArchivo(undefined); setVuelta(vuelta + 1); listo(t.registrado); } }}>
          <div className="grid gap-5 sm:grid-cols-2"><Campo etiqueta={t.desde} tipo="date" requerido {...f.campo('vigenteDesde')} /><Campo etiqueta={t.hasta} tipo="date" requerido {...f.campo('vigenteHasta')} /></div><CampoArchivo etiqueta={t.documento} ayuda={t.documentoAyuda} acepta="application/pdf,image/*" requerido onArchivos={([a]) => setArchivo(a)} /><Boton type="submit" ocupado={registrar.enCurso}>{t.registrar}</Boton></Formulario></section>
      <Dialogo titulo={t.retirar} abierto={!!aRetirar} onCerrar={() => setARetirar(null)}>
        <Formulario error={retirar.error} onEnviar={async () => { if ((await retirar.ejecutar(aRetirar!.id, motivo)).ok) { setARetirar(null); setMotivo(''); listo(t.retirado); } }}><p>{t.retirarTexto}</p><Campo etiqueta={t.motivo} requerido filas={3} name="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} error={retirar.error?.campos.motivo} /><div className="flex flex-wrap gap-3"><Boton type="submit" ocupado={retirar.enCurso}>{t.retirar}</Boton><Boton variante="borde" onClick={() => setARetirar(null)}>{T.acciones.volver}</Boton></div></Formulario></Dialogo></>
  );
}
