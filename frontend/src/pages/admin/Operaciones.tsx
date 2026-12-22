import { Boton } from '../../components/atoms/Boton';
import { Insignia } from '../../components/atoms/Insignia';
import { Estado } from '../../components/molecules/Estado';
import { Nota } from '../../components/molecules/Nota';
import { Tabla } from '../../components/molecules/Tabla';
import { useTitulo } from '../../hooks/base';
import { useEnvioEnRiesgo, usePedidoTodos, useTareaEjecutar } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import { fecha, fechaCorta, soles } from '../../services/formato';
import { useAvisos } from '../../store/avisos';

const t = T.admin;
export function Operaciones() {
  useTitulo(t.operaciones);
  const riesgo = useEnvioEnRiesgo(), pedidos = usePedidoTodos(), tareas = useTareaEjecutar();
  const avisar = useAvisos((s) => s.mostrar);
  return (
    <><h1>{t.operaciones}</h1>
      <section><h2 className="mb-4 text-2xl!">{t.riesgo}</h2><Estado consulta={riesgo} vacio={t.sinRiesgo}>{(d) => <ul className="space-y-2">{d.map((e) => <li key={e.id} className="rounded border-2 border-terracota bg-white p-4"><b>{e.codigo}</b>, {e.artesano}: {t.vencio(fecha(e.fechaLimite))}</li>)}</ul>}</Estado></section>
      <section className="space-y-3"><h2 className="text-2xl!">{t.tareas}</h2><p className="max-w-prose">{t.tareasTexto}</p>{tareas.error && <Nota tono="error" titulo={tareas.error.message} />}<Boton variante="borde" ocupado={tareas.enCurso} onClick={async () => { const r = await tareas.ejecutar(); if (r.ok) { avisar(t.tareasListas(r.datos.pagosConciliados, r.datos.enviosEnRiesgo, r.datos.despublicadas)); riesgo.recargar(); pedidos.recargar(); } }}>{t.ejecutar}</Boton></section>
      <section><h2 className="mb-4 text-2xl!">{t.pedidos}</h2><Estado consulta={pedidos} vacio={t.sinPedidos}>{(d) => <Tabla titulo={t.pedidos} columnas={[t.codigo, t.fecha, T.pedido.detalle, t.total, T.panelArtesano.estadoCol]} filas={d.map((p) => ({ id: p.id, celdas: [p.codigo, fechaCorta(p.creadoEn), p.detalles.map((x) => `${x.cantidad} × ${x.nombreProducto}`).join(', '), soles(p.total), <Insignia key="e" estado={p.estado} />] }))} />}</Estado></section></>
  );
}
