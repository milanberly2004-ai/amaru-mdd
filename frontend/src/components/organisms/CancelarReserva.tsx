import { useState } from 'react';
import { useCancelacionVer, useReservaCancelar } from '../../hooks/compra';
import { T } from '../../i18n/textos';
import { soles } from '../../services/formato';
import type { Reserva } from '../../services/tipos';
import { Boton } from '../atoms/Boton';
import { Campo } from '../atoms/Campo';
import { Dialogo } from '../molecules/Dialogo';
import { Estado } from '../molecules/Estado';
import { Formulario } from '../molecules/Formulario';

const t = T.reserva;
export function CancelarReserva({ r, comunidad, onCerrar, onListo }: { r: Reserva | null; comunidad?: boolean; onCerrar(): void; onListo(): void }) {
  const vista = useCancelacionVer(r && r.id);
  const cancelar = useReservaCancelar();
  const [acepta, setAcepta] = useState(false);
  const [motivo, setMotivo] = useState('');
  const enviar = async () => { const x = await cancelar.ejecutar(r!.id, { ...(acepta ? { aceptaSinReembolso: true } : {}), ...(motivo ? { motivo } : {}) }); if (x.ok) { setMotivo(''); setAcepta(false); onListo(); } };
  return (
    <Dialogo titulo={r ? t.titulo(r.codigo) : ''} abierto={!!r} onCerrar={() => { cancelar.limpiar(); onCerrar(); }}>
      <Estado consulta={vista}>{(v) => {
        const pagada = r?.estado === 'CONFIRMADA', nada = pagada && !v.monto;
        return (
          <Formulario onEnviar={enviar} error={cancelar.error}>
            <p className="text-lg">{!pagada ? t.sinPago : comunidad ? t.devolverTodo(soles(v.monto)) : nada ? t.sinReembolso : t.corresponde(v.porcentaje, soles(v.monto))}</p>
            {nada && <label className="flex min-h-11 items-center gap-3"><input type="checkbox" required checked={acepta} onChange={(e) => setAcepta(e.target.checked)} className="size-5 accent-terracota" />{t.acepto}</label>}
            <Campo etiqueta={comunidad ? t.motivoComunidad : t.motivo} requerido={comunidad} name="motivo" filas={2} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            <div className="flex flex-wrap gap-3"><Boton type="submit" ocupado={cancelar.enCurso} disabled={vista.cargando}>{t.confirmar}</Boton><Boton variante="borde" onClick={onCerrar}>{t.conservar}</Boton></div>
          </Formulario>
        );
      }}</Estado>
    </Dialogo>
  );
}
