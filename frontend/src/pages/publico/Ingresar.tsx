import { Link, Navigate, useSearchParams } from 'react-router';
import { Boton } from '../../components/atoms/Boton';
import { Campo } from '../../components/atoms/Campo';
import { Formulario } from '../../components/molecules/Formulario';
import { Nota } from '../../components/molecules/Nota';
import { INICIO_DE } from '../../components/organisms/Encabezado';
import { useAccion, useFormulario, useTitulo } from '../../hooks/base';
import { T } from '../../i18n/textos';
import { useSesion } from '../../store/sesion';

const t = T.cuenta;
/** Solo se vuelve a rutas internas. */
export const destino = (volver: string | null) => (volver && /^\/(?![/\\])/.test(volver) ? volver : null);
export function Ingresar() {
  useTitulo(t.ingresar);
  const [params] = useSearchParams();
  const { usuario, ingresar } = useSesion();
  const entrar = useAccion(ingresar);
  const f = useFormulario({ email: '', clave: '' }, entrar.error);
  const volver = destino(params.get('volver'));
  if (usuario) return <Navigate to={volver ?? INICIO_DE[usuario.rol]} replace />;
  return (
    <div className="mx-auto max-w-md space-y-6 py-8">
      <h1>{t.ingresar}</h1>{volver && /^\/(checkout|experiencias)/.test(volver) && <Nota>{t.continuar}</Nota>}
      <Formulario error={entrar.error} onEnviar={() => entrar.ejecutar(f.valores.email, f.valores.clave)}>
        <Campo etiqueta={t.correo} tipo="email" autoComplete="email" requerido {...f.campo('email')} /><Campo etiqueta={t.clave} tipo="password" autoComplete="current-password" requerido {...f.campo('clave')} />
        <Boton type="submit" className="w-full" ocupado={entrar.enCurso}>{t.entrar}</Boton>
      </Formulario>
      <p>{t.sinCuenta} <Link to={`/registro${volver ? `?volver=${encodeURIComponent(volver)}` : ''}`} className="font-semibold underline underline-offset-4">{t.crear}</Link></p>
    </div>
  );
}
