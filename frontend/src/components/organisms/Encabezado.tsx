import { useState } from 'react';
import { Link, NavLink } from 'react-router';
import { T } from '../../i18n/textos';
import type { Usuario } from '../../services/tipos';
import { Icono } from '../atoms/Icono';
import { Logo } from '../atoms/Logo';
import { Dialogo } from '../molecules/Dialogo';

const MENU = [['/artesanias', T.nav.artesanias], ['/experiencias', T.nav.experiencias], ['/comunidades', T.nav.comunidades], ['/nosotros', T.nav.nosotros]] as const;
export const INICIO_DE: Record<Usuario['rol'], string> = { COMPRADOR: '/cuenta', ARTESANO: '/artesano', COORDINADOR: '/coordinador', ADMINISTRADOR: '/admin' };

export function Encabezado({ usuario, piezas, onCarrito, onBuscar }: { usuario: Usuario | null; piezas: number; onCarrito(): void; onBuscar(q: string): void }) {
  const [anuncio, setAnuncio] = useState(0);
  const [menu, setMenu] = useState(false);
  const [buscador, setBuscador] = useState(false);
  const girar = (n: number) => setAnuncio((a) => (a + n + T.anuncios.length) % T.anuncios.length);
  const enviar = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); onBuscar(String(new FormData(e.currentTarget).get('q')).trim()); setBuscador(false); };
  const icono = 'grid size-11 place-items-center rounded hover:bg-arena';
  const cuadro = (id: string) => (
    <form role="search" onSubmit={enviar} className="relative w-full"><label htmlFor={id} className="sr-only">{T.nav.buscar}</label>
      <input id={id} name="q" type="search" maxLength={100} placeholder={T.nav.buscarEjemplo} className="min-h-11 w-full rounded border border-tinta-2 bg-white pl-3 pr-12" />
      <button aria-label={T.nav.buscar} className="absolute right-0 top-0 grid size-11 place-items-center"><Icono n="buscar" className="size-5" /></button></form>
  );
  return (
    <header className="mx-auto max-w-[84rem] px-4 pt-3 lg:px-8">
      <div role="region" aria-label={T.nav.anuncios} className="flex items-center justify-center gap-2 rounded bg-terracota text-white">
        <button type="button" onClick={() => girar(-1)} aria-label={T.nav.anuncioAnterior} className="grid size-11 place-items-center"><Icono n="izquierda" className="size-4" /></button>
        <p aria-live="polite" className="min-w-0 flex-1 text-center text-base leading-snug sm:max-w-md">{T.anuncios[anuncio]}</p>
        <button type="button" onClick={() => girar(1)} aria-label={T.nav.anuncioSiguiente} className="grid size-11 place-items-center"><Icono n="derecha" className="size-4" /></button>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1 border-b border-dorado/50 py-4 sm:gap-4 lg:grid-cols-[auto_1fr_auto] lg:gap-8">
        <button type="button" className={`${icono} lg:hidden`} aria-label={T.nav.menu} onClick={() => setMenu(true)}><Icono n="menu" /></button>
        <Link to="/" aria-label={T.nav.inicio}><Logo /></Link>
        <nav aria-label={T.nav.principal} className="hidden justify-center gap-6 lg:flex xl:gap-8">
          {MENU.map(([a, t]) => <NavLink key={a} to={a} className={({ isActive }) => `py-2 underline-offset-8 hover:underline ${isActive ? 'underline decoration-terracota decoration-2' : ''}`}>{t}</NavLink>)}
        </nav>
        <div className="flex items-center justify-end sm:gap-1">
          <div className="mr-2 hidden w-56 lg:block xl:w-64">{cuadro('buscar')}</div>
          <button type="button" className={`${icono} hidden xs:grid lg:hidden`} aria-label={T.nav.buscar} aria-expanded={buscador} onClick={() => setBuscador(!buscador)}><Icono n="buscar" /></button>
          <Link to={usuario ? INICIO_DE[usuario.rol] : '/ingresar'} className={icono} aria-label={usuario ? T.nav.miCuenta(usuario.nombre) : T.nav.ingresar}><Icono n="cuenta" /></Link>
          {(!usuario || usuario.rol === 'COMPRADOR') && (
            <button type="button" onClick={onCarrito} className={`${icono} relative`} aria-label={T.nav.carrito(piezas)}><Icono n="bolsa" />{piezas > 0 && <span aria-hidden className="absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-terracota px-1 text-xs font-bold text-white">{piezas}</span>}</button>
          )}
        </div>
      </div>
      {buscador && <div className="pt-3 lg:hidden">{cuadro('buscar-movil')}</div>}
      <Dialogo titulo={T.nav.menu} abierto={menu} onCerrar={() => setMenu(false)} lateral="izquierda">
        <div className="mb-4">{cuadro('buscar-menu')}</div>
        <nav aria-label={T.nav.principal}><ul>{MENU.map(([a, t]) => <li key={a}><Link to={a} onClick={() => setMenu(false)} className="block border-b border-arena py-4 font-serif text-xl">{t}</Link></li>)}</ul></nav>
      </Dialogo>
    </header>
  );
}
