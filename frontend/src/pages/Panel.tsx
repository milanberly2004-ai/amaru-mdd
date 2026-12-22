import { NavLink, Outlet, useNavigate } from 'react-router';
import { Boton } from '../components/atoms/Boton';
import { T } from '../i18n/textos';
import { useSesion } from '../store/sesion';

export function Panel({ titulo, menu }: { titulo: string; menu: [string, string][] }) {
  const { usuario, salir } = useSesion();
  const ir = useNavigate();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-6 pt-3 lg:grid-cols-[14rem_1fr]">
      <aside className="min-w-0">
        <p className="font-serif text-xl">{titulo}</p><p className="text-tinta-2">{usuario?.nombre}</p>
        <nav aria-label={T.nav.panel} className="mt-4 -mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0"><ul className="flex gap-1 lg:block lg:space-y-1">
          {menu.map(([a, t]) => <li key={a}><NavLink end={a === menu[0][0]} to={a} className={({ isActive }) => `flex min-h-11 items-center whitespace-nowrap rounded px-3 ${isActive ? 'bg-selva text-white' : 'hover:bg-arena'}`}>{t}</NavLink></li>)}
        </ul></nav>
        <Boton variante="texto" className="mt-2 lg:mt-6" onClick={() => { ir('/'); void salir(); }}>{T.acciones.salir}</Boton>
      </aside>
      <div className="min-w-0 space-y-8"><Outlet /></div>
    </div>
  );
}
