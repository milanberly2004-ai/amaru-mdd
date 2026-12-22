import { T } from '../i18n/textos';
import type { Usuario } from './tipos';

export class ErrorApi extends Error {
  constructor(readonly estado: number, readonly codigo: string, mensaje: string, readonly campos: Record<string, string> = {}, readonly regla?: string) { super(mensaje); }
}
const BASE = '/api/v1';
let acceso: string | null = null; // solo en memoria: nunca en localStorage
let renovacion: Promise<Usuario | null> | null = null;
let alPerderSesion = () => {};
export const fijarAcceso = (t: string | null) => { acceso = t; };
export const cuandoSePierdaLaSesion = (f: () => void) => { alPerderSesion = f; };

async function pedir(ruta: string, opciones: RequestInit) {
  try {
    return await fetch(BASE + ruta, { ...opciones, headers: { ...opciones.headers, ...(acceso ? { Authorization: `Bearer ${acceso}` } : {}) } });
  } catch { throw new ErrorApi(0, 'SIN_CONEXION', T.errores.sinConexion); }
}
/** Renueva la sesión con la cookie httpOnly. Una sola renovación a la vez, también entre pestañas. */
export function renovarSesion(): Promise<Usuario | null> {
  renovacion ??= (async () => {
    const renovar = async () => {
      const r = await fetch(`${BASE}/auth/refresh`, { method: 'POST' });
      if (!r.ok) { fijarAcceso(null); return null; }
      const d = await r.json();
      fijarAcceso(d.acceso);
      return d.usuario as Usuario;
    };
    try { return navigator.locks ? await navigator.locks.request('amaru-refresh', renovar) : await renovar(); } finally { renovacion = null; }
  })();
  return renovacion;
}
async function solicitar(ruta: string, opciones: RequestInit = {}) {
  let r = await pedir(ruta, opciones);
  if (r.status === 401 && acceso) {
    if (await renovarSesion()) r = await pedir(ruta, opciones);
    else alPerderSesion();
  }
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new ErrorApi(r.status, e.codigo ?? 'ERROR', e.mensaje ?? T.errores.inesperado, e.campos, e.regla);
  }
  return r;
}
export async function api<R = void>(metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', ruta: string, cuerpo?: object, cabeceras: Record<string, string> = {}): Promise<R> {
  const archivo = cuerpo instanceof FormData;
  const r = await solicitar(ruta, { method: metodo, body: archivo ? cuerpo : cuerpo && JSON.stringify(cuerpo), headers: { ...(cuerpo && !archivo ? { 'Content-Type': 'application/json' } : {}), ...cabeceras } });
  const t = await r.text();
  return (t ? JSON.parse(t) : undefined) as R;
}
/** Los archivos privados exigen sesión, así que se piden con el token y se abren desde memoria. */
export async function abrirArchivo(ruta: string, nombre?: string) {
  const pestana = nombre ? null : window.open('', '_blank');
  try {
    const url = URL.createObjectURL(await (await solicitar(ruta)).blob());
    if (pestana) pestana.location.href = url;
    else Object.assign(document.createElement('a'), { href: url, download: nombre ?? '' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) { pestana?.close(); throw e; }
}
