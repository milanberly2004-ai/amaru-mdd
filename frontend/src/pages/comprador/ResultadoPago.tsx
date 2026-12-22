import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Boton, claseBoton } from '../../components/atoms/Boton';
import { Precio } from '../../components/atoms/Precio';
import { Datos } from '../../components/molecules/Datos';
import { Estado } from '../../components/molecules/Estado';
import { Nota } from '../../components/molecules/Nota';
import { useTitulo } from '../../hooks/base';
import { usePagoIniciar, usePagoSeguir } from '../../hooks/compra';
import { T } from '../../i18n/textos';

const t = T.pago;
export function ResultadoPago() {
  useTitulo(t.titulo);
  const { id = '' } = useParams();
  const consulta = usePagoSeguir(id);
  const pagar = usePagoIniciar();
  const [demora, setDemora] = useState(false);
  useEffect(() => { const x = setTimeout(() => setDemora(true), 45_000); return () => clearTimeout(x); }, []);
  if (consulta.error && !consulta.datos) return <Estado consulta={consulta}>{() => null}</Estado>;
  const p = consulta.datos;
  if (!p) return <p role="status" className="py-16">{T.cargando}</p>;
  const devuelto = p.estado === 'AUTORIZADO' && ['CANCELADO', 'CANCELADA'].includes(p.estadoOperacion);
  const [titulo, texto] = !consulta.final ? [t.esperando, demora ? t.demora : t.esperandoTexto] : devuelto ? [t.reembolso, t.reembolsoTexto] : p.estado === 'AUTORIZADO' ? [t.listo, t.listoTexto(p.codigo)] : [t.rechazado, t.rechazadoTexto];
  const ver = p.pedidoId ? <Link to={`/cuenta/pedidos/${p.pedidoId}`} className={claseBoton(p.estado === 'AUTORIZADO' ? 'primario' : 'borde')}>{t.verPedido}</Link> : <Link to="/cuenta/reservas" className={claseBoton(p.estado === 'AUTORIZADO' ? 'primario' : 'borde')}>{t.verReserva}</Link>;
  return (
    <div className="mx-auto max-w-xl space-y-6 py-10">
      <div role="status" className="space-y-4">{!consulta.final && <span aria-hidden className="block size-10 animate-spin rounded-full border-4 border-terracota border-t-transparent" />}<h1>{titulo}</h1><p className="text-lg">{texto}</p></div>
      <Datos pares={[[t.operacion, p.codigo], [t.importe, <Precio key="p" monto={p.monto} />], [t.motivo, p.motivoRechazo]]} />
      {pagar.error && <Nota tono="error" titulo={pagar.error.message} />}
      <div className="flex flex-wrap gap-3">{p.estado === 'RECHAZADO' && <Boton ocupado={pagar.enCurso} onClick={() => pagar.ejecutar(p)}>{t.reintentar}</Boton>}{(consulta.final || demora) && ver}</div>
    </div>
  );
}
