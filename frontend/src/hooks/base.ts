import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorApi, api } from '../services/api';
import { T } from '../i18n/textos';

export const comoError = (e: unknown) => (e instanceof ErrorApi ? e : new ErrorApi(0, 'ERROR', T.errores.inesperado));

/** Lectura: conserva los datos previos mientras llega la nueva respuesta. Con ruta null no consulta. */
export function useConsulta<D>(ruta: string | null) {
  const [e, set] = useState<{ datos?: D; error?: ErrorApi; ruta?: string; vez?: number }>({});
  const [vez, setVez] = useState(0);
  useEffect(() => {
    if (!ruta) return;
    let vigente = true;
    api<D>('GET', ruta).then((datos) => vigente && set({ datos, ruta, vez }), (x) => vigente && set((a) => ({ datos: a.ruta === ruta ? a.datos : undefined, error: comoError(x), ruta, vez })));
    return () => { vigente = false; };
  }, [ruta, vez]);
  const recargar = useCallback(() => setVez((n) => n + 1), []);
  return { datos: e.datos, error: e.error, cargando: !!ruta && (e.ruta !== ruta || e.vez !== vez), recargar };
}
export type Consulta<D> = ReturnType<typeof useConsulta<D>>;

/** Escritura: evita envíos dobles y expone el error para mostrarlo. */
export function useAccion<A extends unknown[], R>(fn: (...a: A) => Promise<R>) {
  const [enCurso, setEnCurso] = useState(false);
  const [error, setError] = useState<ErrorApi | null>(null);
  const ocupado = useRef(false);
  const ejecutar = async (...a: A): Promise<{ ok: true; datos: R } | { ok: false }> => {
    if (ocupado.current) return { ok: false };
    ocupado.current = true;
    setEnCurso(true);
    setError(null);
    try { return { ok: true, datos: await fn(...a) }; } catch (e) { setError(comoError(e)); return { ok: false }; } finally { ocupado.current = false; setEnCurso(false); }
  };
  return { ejecutar, enCurso, error, limpiar: () => setError(null) };
}

/** Valores de un formulario más los errores por campo que devuelve la API. */
export function useFormulario(inicial: Record<string, string>, error?: ErrorApi | null) {
  const [valores, set] = useState(inicial);
  const [corregidos, setCorregidos] = useState<{ de?: unknown; campos: string[] }>({ campos: [] }); // un campo editado deja de mostrarse con error
  const vistos = corregidos.de === error ? corregidos.campos : [];
  const poner = (d: Record<string, string>) => { set((v) => ({ ...v, ...d })); setCorregidos({ de: error, campos: [...vistos, ...Object.keys(d)] }); };
  return { valores, poner, campo: (name: string) => ({ name, value: valores[name] ?? '', error: vistos.includes(name) ? undefined : error?.campos[name], onChange: (e: { target: { value: string } }) => poner({ [name]: e.target.value }) }) };
}
export function useTitulo(titulo?: string) { useEffect(() => { document.title = titulo ? `${titulo} · AMARU-MDD` : 'AMARU-MDD'; }, [titulo]); }
