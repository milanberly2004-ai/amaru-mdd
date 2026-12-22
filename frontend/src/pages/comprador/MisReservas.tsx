import { useState } from 'react';
import { Link } from 'react-router';
import { Boton } from '../../components/atoms/Boton';
import { Insignia } from '../../components/atoms/Insignia';
import { Datos } from '../../components/molecules/Datos';
import { Dialogo } from '../../components/molecules/Dialogo';
import { Estado } from '../../components/molecules/Estado';
import { Nota } from '../../components/molecules/Nota';
import { CancelarReserva } from '../../components/organisms/CancelarReserva';
import { PanelResena } from '../../components/organisms/PanelResena';
import { useTitulo } from '../../hooks/base';
import { usePagoIniciar, useReservaListar } from '../../hooks/compra';
import { T } from '../../i18n/textos';
import { diaSemana, soles } from '../../services/formato';
import type { Reserva } from '../../services/tipos';
import { useAvisos } from '../../store/avisos';

const t = T.reserva;
export function MisReservas() {
  useTitulo(T.comprador.reservas);
  const consulta = useReservaListar();
  const pagar = usePagoIniciar();
  const avisar = useAvisos((s) => s.mostrar);
  const [cancelar, setCancelar] = useState<Reserva | null>(null);
  const [opinar, setOpinar] = useState<Reserva | null>(null);
  const listo = (m: string) => { setCancelar(null); setOpinar(null); avisar(m); consulta.recargar(); };
  return (
    <><h1>{T.comprador.reservas}</h1>{pagar.error && <Nota tono="error" titulo={pagar.error.message} />}
      <Estado consulta={consulta} vacio={<>{t.vacio} <Link to="/experiencias" className="underline">{T.inicio.verExperiencias}</Link></>}>{(d) => <ul className="space-y-4">{d.map((r) => (
        <li key={r.id} className="flex flex-col gap-5 rounded border border-arena bg-white p-5 sm:flex-row">
          {r.experiencia.foto && <img src={r.experiencia.foto} alt="" className="h-44 w-full rounded object-cover sm:w-36" />}
          <div className="min-w-0 flex-1 space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl!">{r.experiencia.nombre}</h2><Insignia estado={r.estado} /></div>
            <Datos pares={[[t.cuando, `${diaSemana(r.fecha)}, ${r.horaInicio}`], [t.participantes, r.participantes], [t.encuentro, r.experiencia.puntoEncuentro], [t.total, soles(r.total)], [t.devuelto, r.montoReembolso !== null && r.estado === 'CANCELADA' ? soles(r.montoReembolso) : null], [T.pedido.comprobante, r.comprobante]]} />
            <div className="flex flex-wrap gap-3">
              {r.estado === 'PENDIENTE_PAGO' && !r.iniciada && <Boton ocupado={pagar.enCurso} onClick={() => pagar.ejecutar({ reservaId: r.id })}>{T.pedido.pagar}</Boton>}
              {['PENDIENTE_PAGO', 'CONFIRMADA'].includes(r.estado) && !r.iniciada && <Boton variante="borde" onClick={() => setCancelar(r)}>{t.cancelar}</Boton>}
              {r.estado === 'REALIZADA' && !r.resena && <Boton onClick={() => setOpinar(r)}>{T.pedido.opinar}</Boton>}
            </div></div>
        </li>))}</ul>}</Estado>
      <CancelarReserva r={cancelar} onCerrar={() => setCancelar(null)} onListo={() => listo(t.cancelada)} />
      <Dialogo titulo={T.pedido.opinar} abierto={!!opinar} onCerrar={() => setOpinar(null)}>{opinar && <PanelResena origen={{ reservaId: opinar.id }} onListo={() => listo(T.resenas.gracias)} />}</Dialogo></>
  );
}
