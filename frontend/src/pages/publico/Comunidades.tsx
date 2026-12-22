import { Link } from 'react-router';
import { Cenefa } from '../../components/atoms/Cenefa';
import { Estado } from '../../components/molecules/Estado';
import { useTitulo } from '../../hooks/base';
import { useComunidadListar } from '../../hooks/catalogo';
import { T } from '../../i18n/textos';

const t = T.comunidades;
export function Comunidades() {
  useTitulo(t.titulo);
  return (
    <>
      <div className="py-6"><h1>{t.titulo}</h1><p className="mt-2 max-w-prose text-xl">{t.texto}</p></div>
      <Estado consulta={useComunidadListar()}>{(d) => <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{d.map((c) => (
        <li key={c.id} className="flex flex-col overflow-hidden rounded border border-arena bg-white"><div className="bg-selva px-6 pt-8 text-white"><h2><Link to={`/comunidades/${c.id}`} className="underline-offset-4 hover:underline">{c.nombre}</Link></h2><p className="mb-5">{t.pueblo} {c.pueblo}</p><Cenefa className="h-5 text-dorado" /></div>
          <div className="flex-1 space-y-3 p-6"><p>{c.historia}</p><p className="text-tinta-2">{c.productos + c.experiencias ? t.cuenta(c.productos, c.experiencias) : t.nada}</p></div></li>))}</ul>}</Estado>
    </>
  );
}
