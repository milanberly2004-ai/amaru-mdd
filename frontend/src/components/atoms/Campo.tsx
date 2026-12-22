import { useId, type ReactNode } from 'react';

interface Props {
  etiqueta: string; name: string; value: string; onChange(e: { target: { value: string } }): void; error?: string; ayuda?: string; tipo?: string; opciones?: (readonly [string, string])[]; filas?: number;
  requerido?: boolean; min?: number | string; max?: number | string; paso?: string; maxLength?: number; autoComplete?: string; sugerencias?: string[]; prefijo?: ReactNode; inputMode?: 'decimal' | 'numeric' | 'tel';
}
export const claseEntrada = 'min-h-11 w-full rounded border border-tinta-2 bg-white px-3 py-2 aria-invalid:border-2 aria-invalid:border-error';
export function Campo({ etiqueta, error, ayuda, tipo = 'text', opciones, filas, requerido, paso, sugerencias, prefijo, ...r }: Props) {
  const id = useId();
  const comun = { ...r, id, required: requerido, 'aria-invalid': !!error || undefined, 'aria-describedby': error || ayuda ? `${id}-n` : undefined, className: `${claseEntrada} ${prefijo ? 'pl-10' : ''}` };
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{etiqueta}</label>
      <div className="relative">
        {prefijo && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-tinta-2" aria-hidden>{prefijo}</span>}
        {opciones ? <select {...comun}>{opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
          : filas ? <textarea {...comun} rows={filas} /> : <input {...comun} type={tipo} step={paso} list={sugerencias ? `${id}-l` : undefined} />}
        {sugerencias && <datalist id={`${id}-l`}>{sugerencias.map((s) => <option key={s} value={s} />)}</datalist>}
      </div>
      {(error || ayuda) && <p id={`${id}-n`} className={`mt-1 text-base ${error ? 'font-semibold text-error' : 'text-tinta-2'}`}>{error ?? ayuda}</p>}
    </div>
  );
}
