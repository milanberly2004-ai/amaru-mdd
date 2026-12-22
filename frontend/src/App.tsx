import { createElement, lazy, Suspense, type ComponentType } from 'react';
import { Navigate, Outlet, RouterProvider, createBrowserRouter, useLocation } from 'react-router';
import { Nota } from './components/molecules/Nota';
import { T } from './i18n/textos';
import { Panel } from './pages/Panel';
import { ErrorPagina, Marco, NoExiste } from './pages/Marco';
import { Inicio } from './pages/publico/Inicio';
import type { Rol } from './services/tipos';
import { useSesion } from './store/sesion';

const diferida = <K extends string>(carga: () => Promise<Record<K, ComponentType>>, nombre: K) => { const C = lazy<ComponentType>(async () => ({ default: (await carga())[nombre] as ComponentType })); return <Suspense fallback={<p role="status" className="py-16">{T.cargando}</p>}>{createElement(C)}</Suspense>; };

function Privada({ rol }: { rol: Rol }) {
  const { usuario, lista } = useSesion();
  const { pathname, search } = useLocation();
  if (!lista) return <p role="status" className="py-16">{T.cargando}</p>;
  if (!usuario) return <Navigate to={`/ingresar?volver=${encodeURIComponent(pathname + search)}`} replace />;
  return usuario.rol === rol ? <Outlet /> : <div className="py-16"><Nota tono="error" titulo={T.errores.sinPermiso} /></div>;
}
const t = T.panelArtesano, c = T.coordinador, a = T.admin;
const router = createBrowserRouter([{
  element: <Marco />, errorElement: <ErrorPagina />, children: [
    { index: true, element: <Inicio /> },
    { path: 'artesanias', element: diferida(() => import('./pages/publico/Catalogo'), 'Artesanias') }, { path: 'experiencias', element: diferida(() => import('./pages/publico/Catalogo'), 'Experiencias') },
    { path: 'artesanias/:id', element: diferida(() => import('./pages/publico/FichaProducto'), 'FichaProducto') }, { path: 'experiencias/:id', element: diferida(() => import('./pages/publico/FichaExperiencia'), 'FichaExperiencia') },
    { path: 'comunidades', element: diferida(() => import('./pages/publico/Comunidades'), 'Comunidades') }, { path: 'comunidades/:id', element: diferida(() => import('./pages/publico/ComunidadDetalle'), 'ComunidadDetalle') },
    { path: 'artesanos/:id', element: diferida(() => import('./pages/publico/ArtesanoDetalle'), 'ArtesanoDetalle') }, { path: 'nosotros', element: diferida(() => import('./pages/publico/Nosotros'), 'Nosotros') },
    { path: 'carrito', element: diferida(() => import('./pages/publico/Carrito'), 'Carrito') }, { path: 'ingresar', element: diferida(() => import('./pages/publico/Ingresar'), 'Ingresar') }, { path: 'registro', element: diferida(() => import('./pages/publico/Registro'), 'Registro') },
    { element: <Privada rol="COMPRADOR" />, children: [
      { path: 'checkout', element: diferida(() => import('./pages/comprador/Checkout'), 'Checkout') }, { path: 'pago/:id', element: diferida(() => import('./pages/comprador/ResultadoPago'), 'ResultadoPago') },
      { path: 'cuenta', element: <Panel titulo={T.comprador.titulo} menu={[['/cuenta', T.comprador.pedidos], ['/cuenta/reservas', T.comprador.reservas], ['/cuenta/resenas', T.comprador.resenas]]} />, children: [
        { index: true, element: diferida(() => import('./pages/comprador/MisPedidos'), 'MisPedidos') }, { path: 'pedidos/:id', element: diferida(() => import('./pages/comprador/DetallePedido'), 'DetallePedido') },
        { path: 'reservas', element: diferida(() => import('./pages/comprador/MisReservas'), 'MisReservas') }, { path: 'resenas', element: diferida(() => import('./pages/comprador/MisResenas'), 'MisResenas') }] }] },
    { path: 'artesano', element: <Privada rol="ARTESANO" />, children: [{ element: <Panel titulo={t.titulo} menu={[['/artesano', t.inicio], ['/artesano/publicaciones', t.publicaciones], ['/artesano/nueva', t.nueva], ['/artesano/pedidos', t.pedidos], ['/artesano/comisiones', t.comisiones]]} />, children: [
      { index: true, element: diferida(() => import('./pages/artesano/Resumen'), 'Resumen') }, { path: 'publicaciones', element: diferida(() => import('./pages/artesano/MisPublicaciones'), 'MisPublicaciones') },
      { path: 'nueva', element: diferida(() => import('./pages/artesano/EditarPublicacion'), 'NuevaPublicacion') }, { path: 'publicaciones/:tipo/:id', element: diferida(() => import('./pages/artesano/EditarPublicacion'), 'EditarPublicacion') },
      { path: 'pedidos', element: diferida(() => import('./pages/artesano/MisEnvios'), 'MisEnvios') }, { path: 'comisiones', element: diferida(() => import('./pages/artesano/MisComisiones'), 'MisComisiones') }] }] },
    { path: 'coordinador', element: <Privada rol="COORDINADOR" />, children: [{ element: <Panel titulo={c.titulo} menu={[['/coordinador', c.experiencias], ['/coordinador/reservas', c.reservas], ['/coordinador/consentimiento', c.consentimiento]]} />, children: [
      { index: true, element: diferida(() => import('./pages/coordinador/Cupos'), 'Cupos') }, { path: 'reservas', element: diferida(() => import('./pages/coordinador/Reservas'), 'Reservas') }, { path: 'consentimiento', element: diferida(() => import('./pages/coordinador/Consentimiento'), 'Consentimiento') }] }] },
    { path: 'admin', element: <Privada rol="ADMINISTRADOR" />, children: [{ element: <Panel titulo={a.titulo} menu={[['/admin', a.bandeja], ['/admin/operaciones', a.operaciones], ['/admin/liquidacion', a.liquidacion], ['/admin/resenas', a.resenas], ['/admin/comunidades', a.comunidades], ['/admin/bitacora', a.bitacora]]} />, children: [
      { index: true, element: diferida(() => import('./pages/admin/Bandeja'), 'Bandeja') }, { path: 'operaciones', element: diferida(() => import('./pages/admin/Operaciones'), 'Operaciones') }, { path: 'liquidacion', element: diferida(() => import('./pages/admin/Liquidacion'), 'Liquidacion') },
      { path: 'resenas', element: diferida(() => import('./pages/admin/Resenas'), 'Resenas') }, { path: 'comunidades', element: diferida(() => import('./pages/admin/Comunidades'), 'Comunidades') }, { path: 'bitacora', element: diferida(() => import('./pages/admin/Bitacora'), 'Bitacora') }] }] },
    { path: '*', element: <NoExiste /> },
  ],
}]);
export const App = () => <RouterProvider router={router} />;
