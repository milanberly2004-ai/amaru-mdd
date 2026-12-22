import { useState } from 'react';
import { Link } from 'react-router';
import { Boton } from '../../components/atoms/Boton';
import { Campo } from '../../components/atoms/Campo';
import { CampoArchivo } from '../../components/atoms/CampoArchivo';
import { Insignia } from '../../components/atoms/Insignia';
import { Estado } from '../../components/molecules/Estado';
import { Formulario } from '../../components/molecules/Formulario';
import { Nota } from '../../components/molecules/Nota';
import { useFormulario, useTitulo } from '../../hooks/base';
import { useComisionListar, useDocumentoSubir, useEnvioListar, usePerfilEditar, usePerfilVer, usePublicacionMias } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import { fecha, soles } from '../../services/formato';
import type { MiPerfil } from '../../services/tipos';
import { useAvisos } from '../../store/avisos';

const t = T.panelArtesano;
const Tarjeta = ({ a, valor, nota }: { a: string; valor: string | number; nota: string }) => <Link to={a} className="flex flex-col justify-between rounded border border-arena bg-white p-5 hover:border-tinta-2"><span className="font-serif text-3xl">{valor}</span><span className="mt-2">{nota}</span></Link>;

function Verificacion({ p, onCambio }: { p: MiPerfil; onCambio(): void }) {
  const subir = useDocumentoSubir();
  const avisar = useAvisos((s) => s.mostrar);
  const [archivo, setArchivo] = useState<File>();
  const enviar = async () => { if (archivo && (await subir.ejecutar('CONSTANCIA_COMUNAL', archivo)).ok) { avisar(t.constanciaEnviada); onCambio(); } };
  const enRevision = p.estado === 'PENDIENTE' && p.documentos.length > 0;
  return (
    <section className="space-y-4 rounded bg-arena/60 p-6">
      <div className="flex flex-wrap items-center gap-3"><h2 className="text-2xl!">{t.estado}</h2><Insignia estado={p.estado} /></div>
      <p>{enRevision ? t.enRevision : t.textoEstado[p.estado]}</p>
      {p.estado === 'OBSERVADO' && p.observacion && <Nota tono="error" titulo={`${t.observacion}: ${p.observacion}`} />}
      {p.estado !== 'VERIFICADO' && <Formulario onEnviar={enviar} error={subir.error} className="max-w-md space-y-4"><CampoArchivo etiqueta={t.constancia} ayuda={t.constanciaAyuda} acepta="application/pdf,image/*" requerido onArchivos={([a]) => setArchivo(a)} /><Boton type="submit" ocupado={subir.enCurso}>{t.enviarConstancia}</Boton></Formulario>}
      <p>{p.consentimientoVigenteHasta ? t.consentimientoOk(fecha(p.consentimientoVigenteHasta)) : t.consentimientoNo}</p>
    </section>
  );
}
function Perfil({ p, onCambio }: { p: MiPerfil; onCambio(): void }) {
  const editar = usePerfilEditar();
  const avisar = useAvisos((s) => s.mostrar);
  const f = useFormulario({ especialidad: p.especialidad ?? '', biografia: p.biografia ?? '', cuentaLiquidacion: p.cuentaLiquidacion ?? '' }, editar.error);
  return (
    <section><h2 className="mb-4 text-2xl!">{t.perfil}</h2>
      <Formulario error={editar.error} onEnviar={async () => { if ((await editar.ejecutar(f.valores)).ok) { avisar(t.guardado); onCambio(); } }} className="max-w-xl space-y-5">
        <Campo etiqueta={t.especialidad} maxLength={120} {...f.campo('especialidad')} /><Campo etiqueta={t.biografia} filas={4} maxLength={2000} {...f.campo('biografia')} /><Campo etiqueta={t.cuenta} ayuda={t.cuentaAyuda} maxLength={60} {...f.campo('cuentaLiquidacion')} />
        <Boton type="submit" ocupado={editar.enCurso}>{T.acciones.guardar}</Boton>
      </Formulario></section>
  );
}
export function Resumen() {
  useTitulo(t.titulo);
  const perfil = usePerfilVer();
  const envios = useEnvioListar().datos, productos = usePublicacionMias('productos').datos, experiencias = usePublicacionMias('experiencias').datos, comisiones = useComisionListar().datos;
  const corregir = [...(productos ?? []), ...(experiencias ?? [])].filter((p) => p.estado === 'PENDIENTE_CORRECCION').length;
  return (
    <><h1>{t.titulo}</h1>
      <Estado consulta={perfil}>{(p) => <div className="space-y-10">
        {p.estado === 'VERIFICADO' && <div className="grid gap-4 sm:grid-cols-3"><Tarjeta a="/artesano/pedidos" valor={envios?.filter((e) => ['PENDIENTE_PREPARACION', 'LISTO_DESPACHO'].includes(e.estado)).length ?? '…'} nota={t.porPreparar} /><Tarjeta a="/artesano/publicaciones" valor={productos && experiencias ? corregir : '…'} nota={t.porCorregir} /><Tarjeta a="/artesano/comisiones" valor={comisiones ? soles(comisiones.resumen.disponible) : '…'} nota={t.porCobrar} /></div>}
        <Verificacion p={p} onCambio={perfil.recargar} /><Perfil key={p.id} p={p} onCambio={perfil.recargar} />
      </div>}</Estado></>
  );
}
