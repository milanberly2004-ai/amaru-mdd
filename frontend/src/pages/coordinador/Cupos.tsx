import { useState } from 'react';
import { Boton } from '../../components/atoms/Boton';
import { Campo } from '../../components/atoms/Campo';
import { Insignia } from '../../components/atoms/Insignia';
import { Estado } from '../../components/molecules/Estado';
import { Formulario } from '../../components/molecules/Formulario';
import { Calendario } from '../../components/organisms/Calendario';
import { useFormulario, useTitulo } from '../../hooks/base';
import { useDisponibilidad } from '../../hooks/catalogo';
import { useCupoDeclarar, useExperienciaDeComunidad } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import type { MiPublicacion } from '../../services/tipos';
import { useAvisos } from '../../store/avisos';

const t = T.coordinador;
function Gestion({ e }: { e: MiPublicacion }) {
  const cupos = useDisponibilidad(e.id);
  const declarar = useCupoDeclarar();
  const avisar = useAvisos((s) => s.mostrar);
  const [fechas, setFechas] = useState<string[]>([]);
  const [abierta, setAbierta] = useState(true);
  const f = useFormulario({ cupos: String(e.aforo), horaInicio: '08:00' }, declarar.error);
  const elegir = (x: string) => {
    const quita = fechas.includes(x), c = cupos.datos?.find((y) => y.fecha === x);
    if (!quita && !fechas.length && c) { f.poner({ cupos: String(c.cuposTotales), horaInicio: c.horaInicio }); setAbierta(c.habilitado); }
    setFechas(quita ? fechas.filter((y) => y !== x) : [...fechas, x]);
  };
  const enviar = async () => { if ((await declarar.ejecutar(e.id, { fechas, cupos: Number(f.valores.cupos), horaInicio: f.valores.horaInicio, habilitado: abierta })).ok) { setFechas([]); avisar(t.guardado); cupos.recargar(); } };
  return (
    <section className="rounded border border-arena bg-white p-5"><div className="mb-4 flex flex-wrap items-center gap-3"><h2 className="text-2xl!">{e.nombre}</h2><Insignia estado={e.estado} /></div>
      <div className="grid gap-8 md:grid-cols-2">
        <Estado consulta={cupos}>{(d) => <Calendario gestion cupos={d} elegidas={fechas} onElegir={elegir} />}</Estado>
        <Formulario error={declarar.error} onEnviar={enviar} className="space-y-4"><h3>{t.declarar}</h3><p>{t.declararTexto} {t.aforo(e.aforo!)}.</p>
          <p role="status" className="font-semibold">{t.elegidas(fechas.length)}{fechas.length > 0 && <Boton variante="texto" onClick={() => setFechas([])}>{t.limpiar}</Boton>}</p>
          <div className="grid grid-cols-2 gap-4"><Campo etiqueta={t.cupos} tipo="number" min={1} max={e.aforo} requerido {...f.campo('cupos')} /><Campo etiqueta={t.hora} tipo="time" requerido {...f.campo('horaInicio')} /></div>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={abierta} onChange={(x) => setAbierta(x.target.checked)} className="size-5 accent-terracota" />{t.abierta}</label>
          <Boton type="submit" disabled={!fechas.length} ocupado={declarar.enCurso}>{t.guardar}</Boton></Formulario>
      </div></section>
  );
}
export function Cupos() {
  useTitulo(t.experiencias);
  return <><h1>{t.experiencias}</h1><Estado consulta={useExperienciaDeComunidad()} vacio={t.vacio}>{(d) => <div className="space-y-6">{d.map((e) => <Gestion key={e.id} e={e} />)}</div>}</Estado></>;
}
