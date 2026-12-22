import { useId } from 'react';

export function CampoArchivo({ etiqueta, ayuda, acepta, multiple, error, onArchivos, requerido }: { etiqueta: string; ayuda?: string; acepta: string; multiple?: boolean; error?: string; requerido?: boolean; onArchivos(f: File[]): void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{etiqueta}</label>
      <input id={id} type="file" accept={acepta} multiple={multiple} required={requerido} aria-invalid={!!error || undefined} aria-describedby={`${id}-n`} onChange={(e) => onArchivos([...(e.target.files ?? [])])}
        className="block w-full rounded border border-dashed border-tinta-2 bg-white p-2 aria-invalid:border-error file:mr-3 file:min-h-9 file:cursor-pointer file:rounded file:border-0 file:bg-arena file:px-4 file:font-semibold" />
      <p id={`${id}-n`} className={`mt-1 text-base ${error ? 'font-semibold text-error' : 'text-tinta-2'}`}>{error ?? ayuda}</p>
    </div>
  );
}
