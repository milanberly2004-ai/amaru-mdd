import { Insignia } from '../../components/atoms/Insignia';
import { Estado } from '../../components/molecules/Estado';
import { Tabla } from '../../components/molecules/Tabla';
import { useTitulo } from '../../hooks/base';
import { useComisionListar, useLiquidacionListar } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import { fechaCorta, porcentaje, soles } from '../../services/formato';

const t = T.panelArtesano;
export function MisComisiones() {
  useTitulo(t.comisiones);
  return (
    <><h1>{t.comisiones}</h1>
      <Estado consulta={useComisionListar()}>{(d) => <div className="space-y-6">
        <dl className="grid gap-4 sm:grid-cols-3">{([[t.porCumplir, d.resumen.porCumplir, t.porCumplirNota], [t.disponible, d.resumen.disponible, t.disponibleNota], [t.liquidado, d.resumen.liquidado, '']] as const).map(([e, m, n]) => <div key={e} className="rounded border border-arena bg-white p-5"><dt className="font-semibold">{e}</dt><dd className="font-serif text-2xl">{soles(m)}</dd><dd className="text-base text-tinta-2">{n}</dd></div>)}</dl>
        {d.items.length ? <Tabla titulo={t.comisiones} columnas={[t.operacion, t.fecha, t.venta, t.comision, t.recibes, t.estadoCol]} filas={d.items.map((c) => ({ id: c.id, celdas: [c.operacion, fechaCorta(c.creadoEn), soles(c.base), `${soles(c.monto)} (${porcentaje(c.tasa)})`, <b key="n">{soles(c.netoArtesano)}</b>, c.estado === 'PENDIENTE' ? <span key="e">{c.elegibleDesde ? t.disponible : t.porCumplir}</span> : <Insignia key="e" estado={c.estado} />] }))} /> : <p>{t.sinComisiones}</p>}
      </div>}</Estado>
      <section><h2 className="mb-4 text-2xl!">{t.liquidaciones}</h2><Estado consulta={useLiquidacionListar()} vacio={t.sinLiquidaciones}>{(d) => <Tabla titulo={t.liquidaciones} columnas={[t.periodo, t.operaciones, t.recibes, t.estadoCol, t.referencia]} filas={d.map((l) => ({ id: l.id, celdas: [`${fechaCorta(l.periodoDesde)} – ${fechaCorta(l.periodoHasta)}`, l.operaciones, soles(l.montoArtesano), <Insignia key="e" estado={l.estado} />, l.referenciaPago ?? '–'] }))} />}</Estado></section></>
  );
}
