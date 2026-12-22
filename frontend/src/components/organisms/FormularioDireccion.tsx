import type { useFormulario } from '../../hooks/base';
import { T } from '../../i18n/textos';
import type { Zona } from '../../services/tipos';
import { Campo } from '../atoms/Campo';

export function FormularioDireccion({ f, zonas }: { f: ReturnType<typeof useFormulario>; zonas: Zona[] }) {
  const t = T.direccion;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Campo etiqueta={t.destinatario} requerido autoComplete="name" {...f.campo('destinatario')} />
      <Campo etiqueta={t.telefono} requerido tipo="tel" inputMode="tel" autoComplete="tel" {...f.campo('telefono')} />
      <Campo etiqueta={t.departamento} requerido opciones={[['', t.elige], ...zonas.map((z) => [z.departamento, z.conCobertura ? z.departamento : t.sinCobertura(z.departamento)] as const)]} {...f.campo('departamento')} />
      <Campo etiqueta={t.provincia} requerido {...f.campo('provincia')} />
      <Campo etiqueta={t.distrito} requerido {...f.campo('distrito')} />
      <Campo etiqueta={t.linea} requerido autoComplete="street-address" {...f.campo('linea')} />
      <div className="sm:col-span-2"><Campo etiqueta={t.referencia} {...f.campo('referencia')} /></div>
    </div>
  );
}
