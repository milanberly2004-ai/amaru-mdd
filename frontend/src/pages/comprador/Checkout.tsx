import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Boton, claseBoton } from '../../components/atoms/Boton';
import { Precio } from '../../components/atoms/Precio';
import { Estado } from '../../components/molecules/Estado';
import { Formulario } from '../../components/molecules/Formulario';
import { Nota } from '../../components/molecules/Nota';
import { FormularioDireccion } from '../../components/organisms/FormularioDireccion';
import { useFormulario, useTitulo } from '../../hooks/base';
import { useDireccionGuardar, useDireccionListar, usePagoIniciar, usePedidoCotizar, usePedidoCrear, useZonaListar } from '../../hooks/compra';
import { T } from '../../i18n/textos';
import type { Cotizacion, Direccion, Zona } from '../../services/tipos';
import { useCarrito } from '../../store/carrito';
import { useSesion } from '../../store/sesion';

const t = T.checkout;
export function Checkout() {
  useTitulo(t.titulo);
  const vacio = useCarrito((s) => !s.items.length);
  const zonas = useZonaListar(), direcciones = useDireccionListar();
  if (vacio) return <div className="space-y-5 py-10"><h1>{t.titulo}</h1><p>{T.carrito.vacio}</p><Link to="/artesanias" className={claseBoton()}>{T.carrito.explorar}</Link></div>;
  return <><h1 className="mb-6">{t.titulo}</h1><Estado consulta={zonas}>{(z) => <Estado consulta={direcciones}>{(d) => <Contenido zonas={z} direcciones={d} />}</Estado>}</Estado></>;
}
const Opcion = ({ titulo, nota, ...r }: { titulo: string; nota: string; checked: boolean; disabled?: boolean; onChange(): void; name: string }) => (
  <label className="flex cursor-pointer items-start gap-3 rounded border border-tinta-2 bg-white p-4 has-checked:border-2 has-checked:border-terracota has-disabled:cursor-not-allowed has-disabled:opacity-60"><input type="radio" {...r} className="mt-1 size-5 shrink-0 accent-terracota" /><span><span className="block font-semibold">{titulo}</span>{nota}</span></label>
);
function Contenido({ zonas, direcciones }: { zonas: Zona[]; direcciones: Direccion[] }) {
  const usuario = useSesion((s) => s.usuario);
  const firma = useCarrito((s) => s.items.map((i) => `${i.productoId}:${i.cantidad}`).join());
  const [modalidad, setModalidad] = useState<'ENVIO' | 'RECOJO'>('ENVIO');
  const [elegida, setElegida] = useState<string>(direcciones[0]?.id ?? '');
  const [cotizacion, setCotizacion] = useState<Cotizacion>();
  const [guardada, setGuardada] = useState<{ clave: string; id: string }>();
  const [pedido, setPedido] = useState<{ clave: string; id: string }>();
  const guardar = useDireccionGuardar(), cotizar = usePedidoCotizar(), crear = usePedidoCrear(), pagar = usePagoIniciar();
  const f = useFormulario({ destinatario: usuario?.nombre ?? '', telefono: usuario?.telefono ?? '', departamento: '', provincia: '', distrito: '', linea: '', referencia: '' }, guardar.error);
  const departamento = direcciones.find((d) => d.id === elegida)?.departamento ?? f.valores.departamento;
  const digital = cotizacion?.modalidad === 'DIGITAL';
  useEffect(() => { let vigente = true; void cotizar.ejecutar(modalidad, departamento || undefined).then((r) => { if (r.ok && vigente) setCotizacion(r.datos); }); return () => { vigente = false; }; }, [modalidad, departamento, firma]);
  const conEnvio = modalidad === 'ENVIO' && !digital;
  const lista = !!cotizacion && !cotizacion.faltantes.length && (!conEnvio || (!!departamento && cotizacion.cobertura));
  const enviar = async () => {
    let direccionId = elegida;
    if (conEnvio && !direccionId) {
      const clave = JSON.stringify(f.valores);
      if (guardada?.clave === clave) direccionId = guardada.id;
      else {
        const { referencia, ...d } = f.valores;
        const r = await guardar.ejecutar({ ...d, ...(referencia ? { referencia } : {}) });
        if (!r.ok) return;
        direccionId = r.datos.id;
        setGuardada({ clave, id: direccionId });
      }
    }
    const clave = [modalidad, direccionId, firma].join('|'); // si solo falló el pago, se reutiliza el pedido
    let id = pedido?.clave === clave ? pedido.id : undefined;
    if (!id) {
      const r = await crear.ejecutar(cotizacion!.modalidad, conEnvio ? direccionId : undefined);
      if (!r.ok) return;
      id = r.datos.id;
      setPedido({ clave, id });
    }
    await pagar.ejecutar({ pedidoId: id });
  };
  return (
    <Formulario error={guardar.error ?? crear.error ?? pagar.error} onEnviar={enviar} className="grid gap-x-12 gap-y-8 lg:grid-cols-[3fr_2fr] [&>[data-error]]:lg:col-span-2">
      <div className="space-y-8">
        {digital ? <Nota>{t.digital}</Nota> : <fieldset><legend className="mb-3 font-serif text-2xl">{t.entrega}</legend><div className="grid gap-3 sm:grid-cols-2">
          <Opcion name="modalidad" titulo={t.envio} nota={t.envioNota} checked={modalidad === 'ENVIO'} onChange={() => setModalidad('ENVIO')} />
          <Opcion name="modalidad" titulo={t.recojo} nota={cotizacion?.recojoDisponible === false ? t.sinRecojo : t.recojoNota} disabled={cotizacion?.recojoDisponible === false} checked={modalidad === 'RECOJO'} onChange={() => setModalidad('RECOJO')} />
        </div></fieldset>}
        {conEnvio && <fieldset><legend className="mb-3 font-serif text-2xl">{t.direccion}</legend>
          {direcciones.length > 0 && <div className="mb-5 grid gap-3">{direcciones.map((d) => <Opcion key={d.id} name="direccion" titulo={d.destinatario} nota={`${d.linea}, ${d.distrito}, ${d.departamento}`} checked={elegida === d.id} onChange={() => setElegida(d.id)} />)}<Opcion name="direccion" titulo={T.direccion.nueva} nota="" checked={!elegida} onChange={() => setElegida('')} /></div>}
          {!elegida && <FormularioDireccion f={f} zonas={zonas} />}
        </fieldset>}
      </div>
      <section className="space-y-4 self-start rounded bg-arena/60 p-6" aria-label={t.resumen}>
        <h2 className="text-2xl!">{t.resumen}</h2>
        {cotizacion && <>
          <ul className="space-y-2">{cotizacion.items.map((i) => <li key={i.productoId} className="flex justify-between gap-4"><span>{i.cantidad} × {i.nombre}</span><Precio monto={i.importe} className="whitespace-nowrap" /></li>)}</ul>
          <div className="space-y-1 border-t border-dorado pt-3"><p className="flex justify-between">{T.carrito.subtotal} <Precio monto={cotizacion.subtotal} /></p>
            {!digital && <p className="flex justify-between">{t.costoEnvio} {conEnvio ? departamento ? cotizacion.cobertura ? <Precio monto={cotizacion.costoEnvio} /> : '–' : <span>{t.porCalcular}</span> : <span>{t.gratis}</span>}</p>}
            <p className="flex justify-between text-xl font-semibold">{t.total} <Precio monto={cotizacion.total} /></p></div>
          {conEnvio && departamento && cotizacion.cobertura && cotizacion.diasTransito && <p className="text-base">{t.transito(cotizacion.diasTransito)}</p>}
          {conEnvio && departamento && !cotizacion.cobertura && <Nota tono="error" titulo={t.sinCobertura} />}
          {cotizacion.faltantes.length > 0 && <Nota tono="error" titulo={t.faltantes}><Link to="/carrito" className="underline">{t.ajustar}</Link></Nota>}
        </>}
        {cotizar.error && <Nota tono="error" titulo={cotizar.error.message} />}
        <Boton type="submit" className="w-full" disabled={!lista || cotizar.enCurso} ocupado={guardar.enCurso || crear.enCurso || pagar.enCurso}>{t.pagar}</Boton><p className="text-base">{t.seguro}</p>
      </section>
    </Formulario>
  );
}
