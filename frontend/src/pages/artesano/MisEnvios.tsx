import { useState } from 'react';
import { Boton } from '../../components/atoms/Boton';
import { Campo } from '../../components/atoms/Campo';
import { CampoArchivo } from '../../components/atoms/CampoArchivo';
import { Insignia } from '../../components/atoms/Insignia';
import { Datos } from '../../components/molecules/Datos';
import { Dialogo } from '../../components/molecules/Dialogo';
import { Estado } from '../../components/molecules/Estado';
import { Formulario } from '../../components/molecules/Formulario';
import { Nota } from '../../components/molecules/Nota';
import { Tabla } from '../../components/molecules/Tabla';
import { useFormulario, useTitulo } from '../../hooks/base';
import { useReservaListar } from '../../hooks/compra';
import { useEnvioAvanzar, useEnvioEntregar, useEnvioListar } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import { diaSemana, fecha, soles } from '../../services/formato';
import type { Envio } from '../../services/tipos';
import { useAvisos } from '../../store/avisos';

const t = T.panelArtesano;
function Entrega({ e, onListo }: { e: Envio; onListo(): void }) {
  const entregar = useEnvioEntregar();
  const f = useFormulario({ tipo: 'FOTO', recibidoPor: e.direccionEntrega?.destinatario ?? '' }, entregar.error);
  const [archivo, setArchivo] = useState<File>();
  return (
    <Formulario error={entregar.error} onEnviar={async () => { if (archivo && (await entregar.ejecutar(e.id, f.valores.tipo, f.valores.recibidoPor, archivo)).ok) onListo(); }}>
      <Campo etiqueta={t.evidenciaTipo} opciones={[['FOTO', t.foto], ['FIRMA', t.firma]]} {...f.campo('tipo')} /><Campo etiqueta={t.recibe} requerido {...f.campo('recibidoPor')} />
      <CampoArchivo etiqueta={t.archivo} ayuda={t.archivoAyuda} acepta="image/jpeg,image/png,image/webp" requerido onArchivos={([a]) => setArchivo(a)} /><Boton type="submit" ocupado={entregar.enCurso}>{t.entregar}</Boton>
    </Formulario>
  );
}
export function MisEnvios() {
  useTitulo(t.pedidos);
  const consulta = useEnvioListar(), reservas = useReservaListar();
  const avanzar = useEnvioAvanzar();
  const avisar = useAvisos((s) => s.mostrar);
  const [entrega, setEntrega] = useState<Envio | null>(null);
  const hacer = async (e: Envio, accion: 'preparar' | 'enviar') => { const r = await avanzar.ejecutar(e.id, accion); if (r.ok) avisar(accion === 'preparar' ? t.preparado : t.despachado); consulta.recargar(); };
  return (
    <><h1>{t.pedidos}</h1>
      <section><h2 className="mb-4 text-2xl!">{t.pedidosFisicos}</h2>{avanzar.error && <div className="mb-4"><Nota tono="error" titulo={avanzar.error.message} /></div>}
        <Estado consulta={consulta} vacio={t.sinPedidos}>{(d) => <ul className="space-y-4">{d.map((e) => { const x = e.direccionEntrega; return (
          <li key={e.id} className="space-y-3 rounded border border-arena bg-white p-5"><div className="flex flex-wrap items-center gap-3"><h3>{e.lineas?.map((l) => `${l.cantidad} × ${l.nombre}`).join(', ')}</h3><Insignia estado={e.estado} />{e.enRiesgo && e.estado === 'PENDIENTE_PREPARACION' && <Insignia estado="EN_RIESGO" />}</div>
            {e.estado === 'PENDIENTE_PREPARACION' && <p className="font-semibold">{t.plazo(fecha(e.fechaLimite))}</p>}{e.estado === 'INCIDENCIA' && e.detalleIncidencia && <Nota>{e.detalleIncidencia}</Nota>}
            <Datos pares={[[T.admin.codigo, e.codigo], [T.pedido.entrega, T.pedido.modalidades[e.modalidad]], [t.destino, x && `${x.destinatario}, ${x.linea}, ${x.distrito}, ${x.departamento}. ${x.telefono}`], [T.pedido.codigo, e.codigoSeguimiento], [T.pedido.recibio, e.recibidoPor]]} />
            <div className="flex flex-wrap gap-3">{e.estado === 'PENDIENTE_PREPARACION' && <Boton ocupado={avanzar.enCurso} onClick={() => hacer(e, 'preparar')}>{t.preparar}</Boton>}{e.modalidad === 'ENVIO' && ['LISTO_DESPACHO', 'INCIDENCIA'].includes(e.estado) && <Boton ocupado={avanzar.enCurso} onClick={() => hacer(e, 'enviar')}>{e.estado === 'INCIDENCIA' ? t.reintentarDespacho : t.despachar}</Boton>}{e.modalidad === 'RECOJO' && e.estado === 'LISTO_DESPACHO' && <Boton onClick={() => setEntrega(e)}>{t.entregar}</Boton>}</div></li>); })}</ul>}</Estado></section>
      <section><h2 className="mb-4 text-2xl!">{t.reservas}</h2><Estado consulta={reservas} vacio={T.reserva.ninguna}>{(d) => <Tabla titulo={t.reservas} columnas={[T.admin.codigo, T.nav.experiencias, T.reserva.cuando, T.reserva.participantes, T.reserva.total, t.estadoCol]} filas={d.map((r) => ({ id: r.id, celdas: [r.codigo, r.experiencia.nombre, `${diaSemana(r.fecha)}, ${r.horaInicio}`, r.participantes, soles(r.total), <Insignia key="e" estado={r.estado} />] }))} />}</Estado></section>
      <Dialogo titulo={t.entregar} abierto={!!entrega} onCerrar={() => setEntrega(null)}>{entrega && <Entrega e={entrega} onListo={() => { setEntrega(null); avisar(t.entregado); consulta.recargar(); }} />}</Dialogo></>
  );
}
