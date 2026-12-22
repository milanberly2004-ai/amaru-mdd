import { Link } from 'react-router';
import { T } from '../../i18n/textos';

export function Migas({ pasos, actual }: { pasos: [string, string][]; actual: string }) {
  return (
    <nav aria-label={T.nav.migas} className="text-base text-tinta-2">
      <ol className="flex flex-wrap gap-x-2">{pasos.map(([t, a]) => <li key={a}><Link to={a} className="underline-offset-4 hover:underline">{t}</Link> <span aria-hidden>/</span></li>)}<li aria-current="page">{actual}</li></ol>
    </nav>
  );
}
