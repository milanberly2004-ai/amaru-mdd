import { Cenefa } from '../../components/atoms/Cenefa';
import { useTitulo } from '../../hooks/base';
import { useConfiguracionVer } from '../../hooks/catalogo';
import { T } from '../../i18n/textos';
import { porcentaje } from '../../services/formato';

export function Nosotros() {
  useTitulo(T.nav.nosotros);
  const c = useConfiguracionVer();
  const p = c?.politicaCancelacion;
  return (
    <div className="mx-auto max-w-3xl space-y-10 py-8">
      <div><h1>{T.nosotros.titulo}</h1><p className="mt-4 text-xl">{T.nosotros.intro}</p></div><Cenefa />
      {c && p && T.nosotros.bloques(porcentaje(c.tasaComision), T.experiencia.politicaTexto(p.horasTotal, p.horasParcial, p.porcentajeParcial), c.diasPreparacion).map(([titulo, texto]) => <section key={titulo}><h2 className="text-2xl!">{titulo}</h2><p className="mt-2">{texto}</p></section>)}
    </div>
  );
}
