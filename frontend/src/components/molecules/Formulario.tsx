import { useEffect, useRef, type ReactNode } from 'react';
import type { ErrorApi } from '../../services/api';
import { Nota } from './Nota';

/** Muestra el error de la API y lleva el foco al primer campo con problemas. */
export function Formulario({ onEnviar, error, children, className = 'space-y-5' }: { onEnviar(): void; error?: ErrorApi | null; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (error) (ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? ref.current?.querySelector<HTMLElement>('[data-error]'))?.focus(); }, [error]);
  return (
    <form ref={ref} className={className} onSubmit={(e) => { e.preventDefault(); onEnviar(); }}>
      {error && <div tabIndex={-1} data-error><Nota tono="error" titulo={error.message} /></div>}
      {children}
    </form>
  );
}
