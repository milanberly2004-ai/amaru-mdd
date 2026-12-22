import { Link, Navigate, useSearchParams } from 'react-router';
import { Boton } from '../../components/atoms/Boton';
import { Campo } from '../../components/atoms/Campo';
import { Formulario } from '../../components/molecules/Formulario';
import { INICIO_DE } from '../../components/organisms/Encabezado';
import { useAccion, useFormulario, useTitulo } from '../../hooks/base';
import { useComunidadListar } from '../../hooks/catalogo';
import { T } from '../../i18n/textos';
import { useSesion } from '../../store/sesion';
import { destino } from './Ingresar';

const t = T.cuenta;
export function Registro() {
  useTitulo(t.registro);
  const [params] = useSearchParams();
  const { usuario, registrar } = useSesion();
  const crear = useAccion(registrar);
  const comunidades = useComunidadListar().datos ?? [];
  const f = useFormulario({ rol: params.get('rol') === 'ARTESANO' ? 'ARTESANO' : 'COMPRADOR', nombre: '', email: '', clave: '', telefono: '', comunidadId: '' }, crear.error);
  const volver = destino(params.get('volver'));
  if (usuario) return <Navigate to={(usuario.rol === 'COMPRADOR' && volver) || INICIO_DE[usuario.rol]} replace />;
  const artesano = f.valores.rol === 'ARTESANO';
  const enviar = () => { const { comunidadId, telefono, ...d } = f.valores; void crear.ejecutar({ ...d, ...(telefono ? { telefono } : {}), ...(artesano ? { comunidadId } : {}) }); };
  return (
    <div className="mx-auto max-w-md space-y-6 py-8">
      <h1>{t.registro}</h1>
      <Formulario error={crear.error} onEnviar={enviar}>
        <fieldset><legend className="mb-1 font-semibold">{t.quiero}</legend><div className="grid grid-cols-2 gap-3">{([['COMPRADOR', t.comprar], ['ARTESANO', t.vender]] as const).map(([v, e]) => <label key={v} className="flex min-h-14 cursor-pointer items-center gap-3 rounded border border-tinta-2 bg-white p-3 has-checked:border-2 has-checked:border-terracota"><input type="radio" className="size-5 shrink-0 accent-terracota" {...f.campo('rol')} value={v} checked={f.valores.rol === v} aria-invalid={undefined} />{e}</label>)}</div></fieldset>
        <Campo etiqueta={t.nombre} autoComplete="name" requerido {...f.campo('nombre')} /><Campo etiqueta={t.correo} tipo="email" autoComplete="email" requerido {...f.campo('email')} />
        <Campo etiqueta={t.clave} tipo="password" autoComplete="new-password" requerido ayuda={t.claveAyuda} {...f.campo('clave')} /><Campo etiqueta={t.telefono} tipo="tel" autoComplete="tel" {...f.campo('telefono')} />
        {artesano && <Campo etiqueta={t.comunidad} requerido ayuda={t.comunidadAyuda} opciones={[['', t.elige], ...comunidades.map((c) => [c.id, `${c.nombre} (${c.pueblo})`] as const)]} {...f.campo('comunidadId')} />}
        <Boton type="submit" className="w-full" ocupado={crear.enCurso}>{t.crear}</Boton>
      </Formulario>
      <p>{t.conCuenta} <Link to={`/ingresar${volver ? `?volver=${encodeURIComponent(volver)}` : ''}`} className="font-semibold underline underline-offset-4">{t.entrar}</Link></p>
    </div>
  );
}
