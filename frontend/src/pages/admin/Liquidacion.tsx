import { useState } from 'react';
import { Boton } from '../../components/atoms/Boton';
import { Campo } from '../../components/atoms/Campo';
import { Insignia } from '../../components/atoms/Insignia';
import { Datos } from '../../components/molecules/Datos';
import { Dialogo } from '../../components/molecules/Dialogo';
import { Estado } from '../../components/molecules/Estado';
import { Formulario } from '../../components/molecules/Formulario';
import { Tabla } from '../../components/molecules/Tabla';
import { useFormulario, useTitulo } from '../../hooks/base';
import { useBeneficiarioListar, useLiquidacionEjecutar, useLiquidacionListar, useLiquidacionPagar, useLiquidacionPrever } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import { fechaCorta, hoyLima, soles, sumarDias } from '../../services/formato';
import type { Comision, Liquidacion as TLiquidacion, VistaLiquidacion } from '../../services/tipos';
import { useAvisos } from '../../store/avisos';

const t = T.admin, a = T.panelArtesano;
const Comisiones = ({ titulo, lista }: { titulo: string; lista: Comision[] }) => <Tabla titulo={titulo} columnas={[a.operacion, a.estadoCol, a.venta, a.comision, t.recibe]} filas={lista.map((c) => ({ id: c.id, celdas: [c.operacion, <Insignia key="e" estado={c.estadoOperacion} />, soles(c.base), soles(c.monto), soles(c.netoArtesano)] }))} />;
export function Liquidacion() {
  useTitulo(t.liquidacion);
  const beneficiarios = useBeneficiarioListar(), historial = useLiquidacionListar();
  const prever = useLiquidacionPrever(), ejecutar = useLiquidacionEjecutar(), pagar = useLiquidacionPagar();
  const avisar = useAvisos((s) => s.mostrar);
  const f = useFormulario({ artesanoId: '', desde: sumarDias(hoyLima(), -30), hasta: hoyLima() }, prever.error);
  const [vista, setVista] = useState<{ d: VistaLiquidacion; periodo: Record<string, string> }>();
  const [confirmar, setConfirmar] = useState(false);
  const [pendiente, setPendiente] = useState<TLiquidacion | null>(null);
  const [referencia, setReferencia] = useState('');
  const b = beneficiarios.datos?.find((x) => x.id === vista?.periodo.artesanoId);
  const calcular = async () => { const periodo = { ...f.valores }; const r = await prever.ejecutar(periodo); setVista(r.ok ? { d: r.datos, periodo } : undefined); };
  const liquidar = async () => { const r = await ejecutar.ejecutar({ ...vista!.periodo, montoEsperado: vista!.d.montoArtesano, ...(referencia ? { referenciaPago: referencia } : {}) }); if (r.ok) { setConfirmar(false); setReferencia(''); setVista(undefined); avisar(t.liquidado); beneficiarios.recargar(); historial.recargar(); } };
  const registrar = async (ref?: string) => { if ((await pagar.ejecutar(pendiente!.id, ref)).ok) { setPendiente(null); setReferencia(''); avisar(t.pagoRegistrado); historial.recargar(); } };
  return (
    <><h1>{t.liquidacion}</h1>
      <Formulario error={prever.error} onEnviar={calcular} className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto]">
        <Campo etiqueta={t.beneficiario} requerido opciones={[['', t.eligeBeneficiario], ...(beneficiarios.datos ?? []).map((x) => [x.id, t.disponibleDe(x.nombre, soles(x.disponible))] as const)]} {...f.campo('artesanoId')} /><Campo etiqueta={t.desde} tipo="date" requerido {...f.campo('desde')} /><Campo etiqueta={t.hasta} tipo="date" requerido {...f.campo('hasta')} /><Boton type="submit" ocupado={prever.enCurso}>{t.prever}</Boton>
      </Formulario>
      {vista && <section aria-live="polite" className="space-y-5">
        <h2 className="text-2xl!">{t.incluidas}</h2>{vista.d.incluidas.length ? <><Comisiones titulo={t.incluidas} lista={vista.d.incluidas} /><div className="rounded bg-arena/60 p-5"><Datos pares={[[t.ventas, soles(vista.d.montoBruto)], [t.comision, soles(vista.d.montoComision)], [t.aPagar, <b key="m" className="text-xl">{soles(vista.d.montoArtesano)}</b>], [t.cuenta, b?.cuentaLiquidacion ?? t.sinCuenta]]} /><Boton className="mt-4" onClick={() => setConfirmar(true)}>{t.liquidar}</Boton></div></> : <p>{t.nadaIncluido}</p>}
        {vista.d.excluidas.length > 0 && <><h2 className="text-2xl!">{t.excluidas}</h2><Comisiones titulo={t.excluidas} lista={vista.d.excluidas} /></>}
      </section>}
      <section><h2 className="mb-4 text-2xl!">{t.historial}</h2><Estado consulta={historial} vacio={a.sinLiquidaciones}>{(d) => <Tabla titulo={t.historial} columnas={[t.beneficiario, a.periodo, a.operaciones, t.aPagar, a.estadoCol, a.referencia]} filas={d.map((l) => ({ id: l.id, celdas: [l.artesano, `${fechaCorta(l.periodoDesde)} – ${fechaCorta(l.periodoHasta)}`, l.operaciones, soles(l.montoArtesano), <Insignia key="e" estado={l.estado} />, l.referenciaPago ?? <Boton key="p" variante="borde" onClick={() => setPendiente(l)}>{t.registrarPago}</Boton>] }))} />}</Estado></section>
      <Dialogo titulo={t.liquidar} abierto={confirmar} onCerrar={() => setConfirmar(false)}>{vista && <Formulario error={ejecutar.error} onEnviar={liquidar}><p className="text-lg">{t.confirmarLiquidar(soles(vista.d.montoArtesano), b?.nombre ?? '')}</p><Campo etiqueta={t.referencia} ayuda={t.referenciaAyuda} name="referencia" maxLength={100} value={referencia} onChange={(e) => setReferencia(e.target.value)} /><div className="flex flex-wrap gap-3"><Boton type="submit" ocupado={ejecutar.enCurso}>{t.liquidar}</Boton><Boton variante="borde" onClick={() => setConfirmar(false)}>{T.acciones.volver}</Boton></div></Formulario>}</Dialogo>
      <Dialogo titulo={t.registrarPago} abierto={!!pendiente} onCerrar={() => setPendiente(null)}>{pendiente && <Formulario error={pagar.error} onEnviar={() => registrar(referencia)}><p>{pendiente.artesano}: {soles(pendiente.montoArtesano)}</p><Campo etiqueta={t.referenciaPago} requerido name="referencia" maxLength={100} value={referencia} onChange={(e) => setReferencia(e.target.value)} /><div className="flex flex-wrap gap-3"><Boton type="submit" ocupado={pagar.enCurso}>{t.registrarPago}</Boton><Boton variante="borde" disabled={pagar.enCurso} onClick={() => registrar()}>{t.observarPago}</Boton></div></Formulario>}</Dialogo></>
  );
}
