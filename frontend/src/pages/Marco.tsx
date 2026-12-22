import { useEffect, useRef } from 'react';
import { Link, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router';
import { Boton, claseBoton } from '../components/atoms/Boton';
import { Icono } from '../components/atoms/Icono';
import { Precio } from '../components/atoms/Precio';
import { Dialogo } from '../components/molecules/Dialogo';
import { Encabezado } from '../components/organisms/Encabezado';
import { LineaCarrito } from '../components/organisms/LineaCarrito';
import { Pie } from '../components/organisms/Pie';
import { comoError, useTitulo } from '../hooks/base';
import { T } from '../i18n/textos';
import { piezas } from '../services/carrito';
import { useAvisos } from '../store/avisos';
import { useCarrito } from '../store/carrito';
import { usePreferencias } from '../store/preferencias';
import { useSesion } from '../store/sesion';

export function Marco() {
  const usuario = useSesion((s) => s.usuario);
  const carrito = useCarrito();
  const aviso = useAvisos();
  const pref = usePreferencias();
  const ir = useNavigate();
  const { pathname } = useLocation();
  const principal = useRef<HTMLElement>(null);
  const primera = useRef(true);
  // Al cambiar de página, el lector de pantalla empieza por el contenido
  useEffect(() => { if (primera.current) { primera.current = false; return; } carrito.abrir(false); principal.current?.focus({ preventScroll: true }); }, [pathname]);
  return (
    <>
      <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">{T.saltar}</a>
      <Encabezado usuario={usuario} piezas={piezas(carrito)} onCarrito={() => carrito.abrir(true)} onBuscar={(q) => ir(`/artesanias${q ? `?q=${encodeURIComponent(q)}` : ''}`)} />
      <main id="contenido" ref={principal} tabIndex={-1} className="mx-auto min-h-[50vh] max-w-[84rem] px-4 pt-5 outline-none lg:px-8"><Outlet /></main>
      <Pie usd={pref.usd} onUsd={pref.alternarUsd} />
      <Dialogo titulo={T.carrito.titulo} abierto={carrito.abierto} onCerrar={() => carrito.abrir(false)} lateral="derecha">
        {carrito.items.length ? <>
          <ul className="flex-1">{carrito.items.map((i) => <LineaCarrito key={i.productoId} i={i} onCantidad={(n) => carrito.poner(i, n).catch((e) => aviso.mostrar(comoError(e).message, 'error'))} />)}</ul>
          <div className="sticky bottom-0 space-y-3 bg-crema py-4"><p className="flex justify-between text-lg">{T.carrito.subtotal} <Precio monto={carrito.subtotal} /></p>
            <Link to="/checkout" className={claseBoton('primario', 'w-full')} onClick={() => carrito.abrir(false)}>{T.carrito.pagar}</Link><Link to="/carrito" onClick={() => carrito.abrir(false)} className={claseBoton('borde', 'w-full')}>{T.carrito.verTodo}</Link></div>
        </> : <><p className="mb-5">{T.carrito.vacio}</p><Link to="/artesanias" onClick={() => carrito.abrir(false)} className={claseBoton()}>{T.carrito.explorar}</Link></>}
      </Dialogo>
      <div role={aviso.tono === 'error' ? 'alert' : 'status'} className="fixed inset-x-4 bottom-4 z-40 mx-auto max-w-md empty:hidden">
        {aviso.mensaje && <p className={`flex items-center justify-between gap-3 rounded p-3 pl-4 shadow-lg ${aviso.tono === 'error' ? 'bg-error text-white' : 'bg-selva text-white'}`}>{aviso.mensaje}<button type="button" onClick={aviso.cerrar} aria-label={T.acciones.cerrar} className="grid size-11 shrink-0 place-items-center"><Icono n="cerrar" className="size-5" /></button></p>}
      </div>
      <ScrollRestoration />
    </>
  );
}
export function NoExiste() {
  useTitulo(T.errores.pagina);
  return <div className="space-y-5 py-16"><h1>{T.errores.pagina}</h1><p>{T.errores.paginaTexto}</p><Link to="/artesanias" className={claseBoton()}>{T.carrito.explorar}</Link></div>;
}
export function ErrorPagina() {
  return <div className="mx-auto max-w-xl space-y-5 p-8"><h1>{T.errores.fallo}</h1><Boton onClick={() => window.location.reload()}>{T.errores.recargar}</Boton></div>;
}
