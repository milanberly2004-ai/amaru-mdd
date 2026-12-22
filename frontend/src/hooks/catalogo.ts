import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { ArtesanoPublico, Comunidad, ComunidadDetalle, Configuracion, Cupo, Ficha, Resultado, TipoPublicacion } from '../services/tipos';
import { useConsulta } from './base';

export const useConfiguracionVer = () => useConsulta<Configuracion>('/configuracion').datos;
export const useComunidadListar = () => useConsulta<Comunidad[]>('/comunidades');
export const useComunidadVer = (id: string) => useConsulta<ComunidadDetalle>(`/comunidades/${id}`);
export const useArtesanoVer = (id: string) => useConsulta<ArtesanoPublico>(`/artesanos/${id}`);
export const useFichaVer = (tipo: TipoPublicacion, id: string) => useConsulta<Ficha>(`/${tipo}/${id}`);
export const useDisponibilidad = (id: string) => useConsulta<Cupo[]>(`/experiencias/${id}/calendario`);
export const useCatalogoListar = (tipo: TipoPublicacion, filtro = '') => useConsulta<Resultado>(`/${tipo}?${filtro}`);

const CLAVES = ['q', 'tipo', 'comunidad', 'categoria', 'tecnica', 'material', 'precioMin', 'precioMax', 'disponibles'];
/** Los filtros viven en la dirección: se pueden compartir y el botón Atrás funciona. */
export function useCatalogoFiltrar(tipo: TipoPublicacion) {
  const [params, setParams] = useSearchParams();
  const ruta = useMemo(() => { const p = new URLSearchParams(); for (const k of [...CLAVES, 'orden', 'pagina']) { const v = params.get(k); if (v) p.set(k, v); } return `/${tipo}?${p}`; }, [params, tipo]);
  const activos = CLAVES.flatMap((k) => (params.get(k) ? [[k, params.get(k)!] as const] : []));
  const cambiar = (cambios: Record<string, string>) => setParams((previo) => {
    const p = new URLSearchParams(previo);
    if (!('pagina' in cambios)) p.delete('pagina');
    for (const [k, v] of Object.entries(cambios)) if (v) p.set(k, v); else p.delete(k);
    return p;
  }, { preventScrollReset: true });
  return { consulta: useConsulta<Resultado>(ruta), activos, valor: (k: string) => params.get(k) ?? '', cambiar, limpiar: () => setParams({}) };
}
