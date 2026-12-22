import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { Boton } from '../../components/atoms/Boton';
import { Precio } from '../../components/atoms/Precio';
import { Cantidad } from '../../components/molecules/Cantidad';
import { Datos } from '../../components/molecules/Datos';
import { Estado } from '../../components/molecules/Estado';
import { Nota } from '../../components/molecules/Nota';
import { Calendario } from '../../components/organisms/Calendario';
import { FichaBase } from '../../components/organisms/FichaBase';
import { useTitulo } from '../../hooks/base';
import { useCatalogoListar, useConfiguracionVer, useDisponibilidad, useFichaVer } from '../../hooks/catalogo';
import { usePagoIniciar, useReservaCrear } from '../../hooks/compra';
import { T } from '../../i18n/textos';
import { diaSemana, duracion } from '../../services/formato';
import type { Ficha } from '../../services/tipos';
import { usePreferencias } from '../../store/preferencias';
import { useSesion } from '../../store/sesion';

const t = T.experiencia;
export function FichaExperiencia() {
  const { id = '' } = useParams();
  return <Estado key={id} consulta={useFichaVer('experiencias', id)}>{(p) => <Contenido p={p} />}</Estado>;
}
function Contenido({ p }: { p: Ficha }) {
  useTitulo(p.nombre);
  const ir = useNavigate();
  const [params] = useSearchParams();
  const cfg = useConfiguracionVer();
  const usd = usePreferencias((s) => s.usd);
  const rol = useSesion((s) => s.usuario?.rol);
  const cupos = useDisponibilidad(p.id);
  const [fecha, setFecha] = useState(params.get('fecha') ?? '');
  const [n, setN] = useState(Math.max(1, Number(params.get('personas')) || 1));
  const [creada, setCreada] = useState<{ id: string; clave: string } | null>(null);
  const crear = useReservaCrear();
  const pagar = usePagoIniciar();
  const relacionadas = useCatalogoListar('experiencias', `comunidad=${p.comunidad.id}`).datos?.items.filter((x) => x.id !== p.id) ?? [];
  const cupo = cupos.datos?.find((c) => c.fecha === fecha && c.disponible);
  const personas = Math.min(n, cupo?.cuposLibres ?? 1);
  const error = crear.error ?? pagar.error;
  const reservar = async () => {
    if (!rol) return ir(`/ingresar?volver=${encodeURIComponent(`/experiencias/${p.id}?fecha=${fecha}&personas=${personas}`)}`);
    const clave = `${cupo!.id}-${personas}`; // si solo falló el pago, no se crea otra reserva
    let id = creada?.clave === clave ? creada.id : undefined;
    if (!id) {
      const r = await crear.ejecutar({ experienciaId: p.id, cupoFechaId: cupo!.id, participantes: personas });
      if (!r.ok) return cupos.recargar();
      id = r.datos.id;
      setCreada({ id, clave });
    }
    await pagar.ejecutar({ reservaId: id });
  };
  const compra = (
    <section aria-label={t.elige} className="space-y-4">
      <h2 className="text-xl!">{t.elige}</h2>
      <Estado consulta={cupos}>{(d) => d.some((c) => c.disponible) ? <Calendario cupos={d} elegidas={fecha ? [fecha] : []} onElegir={setFecha} /> : <p>{t.sinFechas}</p>}</Estado>
      {cupo && <>
        <p aria-live="polite" className="font-semibold first-letter:uppercase">{t.eleccion(diaSemana(cupo.fecha), cupo.horaInicio)}</p>
        <div className="flex items-center justify-between"><span>{t.participantes}</span><Cantidad etiqueta={t.participantes} valor={personas} max={cupo.cuposLibres} onCambio={setN} /></div>
        <p className="flex justify-between text-xl">{t.total} <Precio monto={p.precio * personas} tipoCambio={usd ? cfg?.tipoCambioUsd : undefined} /></p>
      </>}
      {error && <Nota tono="error" titulo={error.message} />}
      {rol && rol !== 'COMPRADOR' ? <Nota>{T.ficha.soloCompradores}</Nota> : <><Boton className="w-full" disabled={!cupo} ocupado={crear.enCurso || pagar.enCurso} onClick={reservar}>{t.reservar}</Boton><p className="text-base text-tinta-2">{t.sinRetener}</p></>}
    </section>
  );
  const bloque = (titulo: string, texto?: string | null) => texto && <section><h2 className="mb-2 text-2xl!">{titulo}</h2><p className="whitespace-pre-line">{texto}</p></section>;
  const detalle = (
    <>
      <Datos pares={[[t.duracion, duracion(p.duracionMinutos!)], [t.aforo, t.personas(p.aforo!)], [t.encuentro, p.puntoEncuentro], [T.ficha.material, p.material], [T.ficha.tecnica, p.tecnica]]} />
      {!!p.itinerario?.length && <section><h2 className="mb-3 text-2xl!">{t.itinerario}</h2><ol className="space-y-2">{p.itinerario.map((x, i) => <li key={i} className="flex gap-5"><time className="font-semibold tabular-nums">{x.hora}</time><span>{x.actividad}</span></li>)}</ol></section>}
      {bloque(t.incluye, p.incluye)}{bloque(t.noIncluye, p.noIncluye)}{bloque(t.requisitos, p.requisitos)}
      {cfg && bloque(t.politica, t.politicaTexto(cfg.politicaCancelacion.horasTotal, cfg.politicaCancelacion.horasParcial, cfg.politicaCancelacion.porcentajeParcial))}
    </>
  );
  return <FichaBase p={p} tipo="experiencias" relacionadas={relacionadas} tipoCambio={usd ? cfg?.tipoCambioUsd : undefined} compra={compra} detalle={detalle} />;
}
