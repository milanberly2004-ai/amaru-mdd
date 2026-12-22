import { useState } from 'react';
import { Boton } from '../../components/atoms/Boton';
import { Insignia } from '../../components/atoms/Insignia';
import { Datos } from '../../components/molecules/Datos';
import { Estado } from '../../components/molecules/Estado';
import { Nota } from '../../components/molecules/Nota';
import { CancelarReserva } from '../../components/organisms/CancelarReserva';
import { useTitulo } from '../../hooks/base';
import { useReservaListar } from '../../hooks/compra';
import { useReservaRealizar } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import { diaSemana, soles } from '../../services/formato';
import type { Reserva } from '../../services/tipos';
import { useAvisos } from '../../store/avisos';

const t = T.reserva;
export function Reservas() {
  useTitulo(T.coordinador.reservas);
  const consulta = useReservaListar();
  const realizar = useReservaRealizar();
  const avisar = useAvisos((s) => s.mostrar);
  const [cancelar, setCancelar] = useState<Reserva | null>(null);
  return (
    <><h1>{T.coordinador.reservas}</h1>{realizar.error && <Nota tono="error" titulo={realizar.error.message} />}
      <Estado consulta={consulta} vacio={t.ninguna}>{(d) => <ul className="space-y-4">{d.map((r) => (
        <li key={r.id} className="space-y-3 rounded border border-arena bg-white p-5"><div className="flex flex-wrap items-center gap-3"><h2 className="text-xl!">{r.experiencia.nombre}</h2><Insignia estado={r.estado} /></div>
          <Datos pares={[[t.cuando, `${diaSemana(r.fecha)}, ${r.horaInicio}`], [t.comprador, r.comprador], [t.participantes, r.participantes], [t.total, soles(r.total)], [T.admin.codigo, r.codigo], ['', r.canceladaPor && t.canceladaPor(r.canceladaPor)]]} />
          {r.estado === 'CONFIRMADA' && <div className="flex flex-wrap gap-3">{r.iniciada ? <Boton ocupado={realizar.enCurso} onClick={async () => { if ((await realizar.ejecutar(r.id)).ok) { avisar(t.realizada); consulta.recargar(); } }}>{t.realizar}</Boton> : <Boton variante="borde" onClick={() => setCancelar(r)}>{t.cancelar}</Boton>}</div>}</li>))}</ul>}</Estado>
      <CancelarReserva comunidad r={cancelar} onCerrar={() => setCancelar(null)} onListo={() => { setCancelar(null); avisar(t.cancelada); consulta.recargar(); }} /></>
  );
}
