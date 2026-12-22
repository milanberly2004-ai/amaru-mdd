import { Link } from 'react-router';
import { T } from '../../i18n/textos';
import { Cenefa } from '../atoms/Cenefa';

export function Pie({ usd, onUsd }: { usd: boolean; onUsd(): void }) {
  return (
    <footer className="mt-20 bg-selva text-white">
      <Cenefa className="h-5 bg-crema text-selva" />
      <div className="mx-auto grid max-w-[84rem] gap-8 px-4 py-10 sm:grid-cols-3 lg:px-8">
        <div><p className="font-serif text-xl">{T.marca}</p><p className="mt-2 max-w-xs">{T.pie.lema}</p></div>
        <nav aria-label={T.pie.enlaces}><ul className="space-y-2">{T.pie.menu.map(([a, t]) => <li key={a}><Link to={a} className="inline-block py-1 underline-offset-4 hover:underline">{t}</Link></li>)}</ul></nav>
        <div><button type="button" aria-pressed={usd} onClick={onUsd} className="min-h-11 rounded border border-white px-4 hover:bg-white/10">{usd ? T.pie.ocultarUsd : T.pie.verUsd}</button><p className="mt-3">{T.pie.usd}</p></div>
      </div>
      <p className="border-t border-white/25 px-4 py-4 text-center text-base">{T.pie.demo}</p>
    </footer>
  );
}
