import type { MiPublicacion, Paso, TipoPublicacion } from './tipos';

export type Clase = 'FISICO' | 'DIGITAL' | 'EXPERIENCIA';
export type Valores = Record<string, string>;
export const rutaDe = (c: Clase): TipoPublicacion => (c === 'EXPERIENCIA' ? 'experiencias' : 'productos');
export const claseDe = (t: TipoPublicacion, p: MiPublicacion): Clase => (t === 'experiencias' ? 'EXPERIENCIA' : p.tipo!);

const COMUNES = ['nombre', 'categoria', 'descripcion', 'historia', 'material', 'tecnica', 'precio'];
const PROPIOS: Record<Clase, string[]> = {
  FISICO: ['dimensiones', 'pesoGramos', 'stock'], DIGITAL: [], EXPERIENCIA: ['duracionMinutos', 'aforo', 'puntoEncuentro', 'incluye', 'noIncluye', 'requisitos'],
};
const NUMEROS = ['precio', 'pesoGramos', 'stock', 'duracionMinutos', 'aforo'];
const camposDe = (c: Clase) => [...COMUNES, ...PROPIOS[c]];

export const aValores = (p?: MiPublicacion): Valores => Object.fromEntries([...new Set([...COMUNES, ...PROPIOS.FISICO, ...PROPIOS.EXPERIENCIA])].map((k) => [k, String((p as Record<string, unknown> | undefined)?.[k] ?? '')]));
/** Solo se envía lo que corresponde a cada clase; el servidor valida el contenido (R4). */
export function aCuerpo(clase: Clase, v: Valores, itinerario: Paso[], comunidadId: string, nueva: boolean) {
  const cuerpo: Record<string, unknown> = { comunidadId };
  for (const k of camposDe(clase)) if (NUMEROS.includes(k)) { if (v[k]) cuerpo[k] = Number(v[k]); } else if (v[k] || !nueva) cuerpo[k] = v[k];
  if (clase === 'EXPERIENCIA') cuerpo.itinerario = itinerario.filter((p) => p.hora && p.actividad);
  else if (nueva) cuerpo.tipo = clase;
  return cuerpo;
}
