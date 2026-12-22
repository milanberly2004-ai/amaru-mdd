import { useState } from 'react';
import { useParams } from 'react-router';
import { Boton } from '../../components/atoms/Boton';
import { Estrellas } from '../../components/atoms/Estrellas';
import { Insignia } from '../../components/atoms/Insignia';
import { Precio } from '../../components/atoms/Precio';
import { Datos } from '../../components/molecules/Datos';
import { Dialogo } from '../../components/molecules/Dialogo';
import { Estado } from '../../components/molecules/Estado';
import { Migas } from '../../components/molecules/Migas';
import { Nota } from '../../components/molecules/Nota';
import { LineaTiempo } from '../../components/organisms/LineaTiempo';
import { PanelResena } from '../../components/organisms/PanelResena';
import { useTitulo } from '../../hooks/base';
import { usePagoIniciar, usePedidoVer } from '../../hooks/compra';
import { useArchivoAbrir, useEnvioSeguir } from '../../hooks/gestion';
import { ETIQUETAS, T } from '../../i18n/textos';
import { fecha, soles } from '../../services/formato';
import type { Envio } from '../../services/tipos';
import { useAvisos } from '../../store/avisos';

const t = T.pedido;
function Paquete({ e }: { e: Envio }) {
  const seguimiento = useEnvioSeguir(e.estado === 'ENVIADO' || e.estado === 'INCIDENCIA' ? e.id : null); // consulta al operador
  const abrir = useArchivoAbrir();
  const v = seguimiento.datos ?? e;
  return (
    <section className="rounded border border-arena bg-white p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl!">{t.envioDe(e.artesano!, e.comunidad!)}</h2><Insignia estado={v.estado} /></div>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-4"><Datos pares={[[t.operador, v.operador], [t.codigo, v.codigoSeguimiento], [t.plazo, v.estado === 'PENDIENTE_PREPARACION' && fecha(v.fechaLimite)], [t.recibio, v.recibidoPor]]} />
          {(seguimiento.error?.message ?? v.avisoOperador) && <Nota>{seguimiento.error?.message ?? v.avisoOperador}</Nota>}
          {v.tieneEvidencia && <Boton variante="borde" ocupado={abrir.enCurso} onClick={() => abrir.ejecutar(`/envios/${e.id}/evidencia`)}>{t.evidencia}</Boton>}
          {abrir.error && <Nota tono="error" titulo={abrir.error.message} />}
          {['ENVIADO', 'INCIDENCIA'].includes(v.estado) && <Boton variante="borde" ocupado={seguimiento.cargando} onClick={seguimiento.recargar}>{t.actualizar}</Boton>}</div>
        <LineaTiempo eventos={v.eventos ?? []} />
      </div>
    </section>
  );
}
export function DetallePedido() {
  const { id = '' } = useParams();
  const consulta = usePedidoVer(id);
  const pagar = usePagoIniciar(), abrir = useArchivoAbrir();
  const [opinar, setOpinar] = useState(false);
  const avisar = useAvisos((s) => s.mostrar);
  useTitulo(consulta.datos && t.pedido(consulta.datos.codigo));
  return <Estado consulta={consulta}>{(p) => {
    const d = p.direccionEntrega, pagado = !['PENDIENTE_PAGO', 'CANCELADO'].includes(p.estado);
    return (
      <div className="space-y-6">
        <Migas pasos={[[T.comprador.pedidos, '/cuenta']]} actual={p.codigo} />
        <div className="flex flex-wrap items-center gap-4"><h1>{t.pedido(p.codigo)}</h1><Insignia estado={p.estado} /></div>
        {p.motivoCancelacion && <Nota titulo={p.motivoCancelacion}>{p.reembolso && <p>{t.reembolso}: {soles(p.reembolso.monto)}, {ETIQUETAS[p.reembolso.estado]?.toLowerCase()}</p>}</Nota>}
        <Datos pares={[[t.realizado, fecha(p.creadoEn)], [t.entrega, t.modalidades[p.modalidad]], [T.direccion.linea, d && `${d.destinatario}, ${d.linea}, ${d.distrito}, ${d.departamento}`], [t.comprobante, p.comprobante && `${p.comprobante} ${t.comprobanteNota}`]]} />
        <section className="rounded border border-arena bg-white p-5"><h2 className="text-xl!">{t.detalle}</h2>
          <ul className="mt-3 divide-y divide-arena">{p.detalles.map((x) => <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span>{x.nombreProducto}<span className="block text-tinta-2">{t.precioUnitario(x.cantidad, soles(x.precioUnitario))}</span></span>{!x.requiereEnvio && pagado ? <Boton variante="borde" ocupado={abrir.enCurso} onClick={() => abrir.ejecutar(`/pedidos/${p.id}/descargas/${x.productoId}`, x.nombreProducto)}>{t.descargar}</Boton> : null}</li>)}</ul>
          {abrir.error && <Nota tono="error" titulo={abrir.error.message} />}
          <div className="border-t border-arena pt-3"><p className="flex justify-between">{T.checkout.costoEnvio} <Precio monto={p.costoEnvio} /></p><p className="flex justify-between text-xl font-semibold">{T.checkout.total} <Precio monto={p.total} /></p></div>
          {p.estado === 'PENDIENTE_PAGO' && <div className="mt-4 space-y-3">{pagar.error && <Nota tono="error" titulo={pagar.error.message} />}<Boton ocupado={pagar.enCurso} onClick={() => pagar.ejecutar({ pedidoId: p.id })}>{t.pagar}</Boton></div>}
        </section>
        {p.envios.map((e) => <Paquete key={e.id} e={e} />)}
        {p.resena ? <section className="rounded border border-arena bg-white p-5"><Estrellas valor={p.resena.valoracion} /><p className="mt-1">{p.resena.comentario}</p></section> : p.estado === 'ENTREGADO' && <Boton onClick={() => setOpinar(true)}>{t.opinar}</Boton>}
        <Dialogo titulo={t.opinar} abierto={opinar} onCerrar={() => setOpinar(false)}><PanelResena origen={{ pedidoId: p.id }} productos={p.detalles.map((x) => ({ productoId: x.productoId, nombre: x.nombreProducto }))} onListo={() => { setOpinar(false); avisar(T.resenas.gracias); consulta.recargar(); }} /></Dialogo>
      </div>
    );
  }}</Estado>;
}
