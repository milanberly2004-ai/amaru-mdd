import { useEffect, useState } from 'react';
import { abrirArchivo, api } from '../services/api';
import type { Bandeja, Beneficiario, Comisiones, Consentimiento, Cupo, Envio, EnvioRiesgo, Foto, Liquidacion, MiPerfil, MiPublicacion, PaginaBitacora, Pedido, ResenaModerable, TipoPublicacion, VistaLiquidacion } from '../services/tipos';
import { useAccion, useConsulta } from './base';

export const useArchivoAbrir = () => useAccion((ruta: string, nombre?: string) => abrirArchivo(ruta, nombre));
const formulario = (d: Record<string, string | File>) => { const f = new FormData(); for (const [k, v] of Object.entries(d)) f.append(k, v); return f; };

// ---------- Artesano ----------
export const usePerfilVer = () => useConsulta<MiPerfil>('/artesanos/mi-perfil');
export const usePerfilEditar = () => useAccion((d: object) => api('PATCH', '/artesanos/mi-perfil', d));
export const useDocumentoSubir = () => useAccion((tipo: string, archivo: File) => api('POST', '/artesanos/mi-perfil/documentos', formulario({ tipo, archivo })));
export const usePublicacionMias = (tipo: TipoPublicacion) => useConsulta<MiPublicacion[]>(`/${tipo}/mias`);
export const usePublicacionVer = (tipo: TipoPublicacion, id?: string) => useConsulta<MiPublicacion>(id ? `/${tipo}/mias/${id}` : null);
export const usePublicacionCambiar = () => useAccion((tipo: TipoPublicacion, id: string, accion: 'publicar' | 'retirar' | 'eliminar') => (accion === 'eliminar' ? api('DELETE', `/${tipo}/${id}`) : api('POST', `/${tipo}/${id}/${accion}`)));
export const useFotoQuitar = () => useAccion((tipo: TipoPublicacion, id: string, foto: string) => api<Foto[]>('DELETE', `/${tipo}/${id}/fotos/${foto}`));
export interface Guardado { tipo: TipoPublicacion; id?: string; cuerpo: object; fotos: File[]; digital: File | null; enviar: boolean; alCrear(id: string): void; alSubir(fotos: Foto[]): void }
export const usePublicacionGuardar = () => useAccion(async (d: Guardado) => {
  const id = d.id ?? (await api<MiPublicacion>('POST', `/${d.tipo}`, d.cuerpo)).id;
  if (d.id) await api('PATCH', `/${d.tipo}/${id}`, d.cuerpo);
  else d.alCrear(id); // si falla un paso posterior, se continúa sobre el mismo borrador
  if (d.fotos.length) { const f = new FormData(); d.fotos.forEach((x) => f.append('fotos', x)); d.alSubir((await api<MiPublicacion>('POST', `/${d.tipo}/${id}/fotos`, f)).fotos); }
  if (d.digital) await api('POST', `/${d.tipo}/${id}/archivo-digital`, formulario({ archivo: d.digital }));
  if (d.enviar) await api('POST', `/${d.tipo}/${id}/publicar`);
  return id;
});
export function useComisionSimular(precio: string) {
  const [estable, set] = useState(precio);
  useEffect(() => { const t = setTimeout(() => set(precio), 350); return () => clearTimeout(t); }, [precio]);
  return useConsulta<{ tasa: number; monto: number; netoArtesano: number }>(Number(estable) > 0 ? `/comisiones/simular?precio=${Number(estable)}` : null);
}
export const useEnvioListar = () => useConsulta<Envio[]>('/envios');
export const useEnvioSeguir = (id: string | null) => useConsulta<Envio>(id && `/envios/${id}/tracking`);
export const useEnvioAvanzar = () => useAccion((id: string, accion: 'preparar' | 'enviar') => api<Envio>('POST', `/envios/${id}/${accion}`));
export const useEnvioEntregar = () => useAccion((id: string, tipo: string, recibidoPor: string, evidencia: File) => api<Envio>('POST', `/envios/${id}/entregar`, formulario({ tipo, recibidoPor, evidencia })));
export const useComisionListar = () => useConsulta<Comisiones>('/comisiones');
export const useLiquidacionListar = () => useConsulta<Liquidacion[]>('/liquidaciones');

// ---------- Coordinador ----------
export const useExperienciaDeComunidad = () => useConsulta<MiPublicacion[]>('/experiencias/mi-comunidad');
export const useCupoDeclarar = () => useAccion((id: string, d: object) => api<Cupo[]>('PUT', `/experiencias/${id}/cupos`, d));
export const useReservaRealizar = () => useAccion((id: string) => api('POST', `/reservas/${id}/realizar`));
export const useConsentimientoListar = () => useConsulta<Consentimiento[]>('/consentimientos');
export const useConsentimientoRegistrar = () => useAccion((d: Record<string, string>, archivo: File) => api('POST', '/consentimientos', formulario({ ...d, archivo })));
export const useConsentimientoValidar = () => useAccion((id: string) => api('POST', `/consentimientos/${id}/validar`));
export const useConsentimientoRetirar = () => useAccion((id: string, motivo: string) => api('POST', `/consentimientos/${id}/retirar`, { motivo }));

// ---------- Administrador ----------
export const useBandejaVer = () => useConsulta<Bandeja>('/admin/bandeja');
export const useSolicitudResolver = () => useAccion((recurso: string, observacion?: string) => api('POST', `/admin/${recurso}/${observacion ? 'observar' : 'aprobar'}`, observacion ? { observacion } : undefined));
export const useBitacoraConsultar = (filtro: string) => useConsulta<PaginaBitacora>(`/admin/bitacora?${filtro}`);
export const useBeneficiarioListar = () => useConsulta<Beneficiario[]>('/liquidaciones/beneficiarios');
export const useLiquidacionPrever = () => useAccion((d: object) => api<VistaLiquidacion>('POST', '/liquidaciones/previsualizar', d));
export const useLiquidacionEjecutar = () => useAccion((d: object) => api<Liquidacion>('POST', '/liquidaciones', d));
export const useLiquidacionPagar = () => useAccion((id: string, referenciaPago?: string) => api('POST', `/liquidaciones/${id}/pago`, { referenciaPago }));
export const useResenaModerables = () => useConsulta<ResenaModerable[]>('/admin/resenas');
export const useResenaModerar = () => useAccion((id: string, estado: string) => api('POST', `/admin/resenas/${id}/moderar`, { estado }));
export const useEnvioEnRiesgo = () => useConsulta<EnvioRiesgo[]>('/envios/en-riesgo');
export const usePedidoTodos = () => useConsulta<Pedido[]>('/pedidos');
export const useTareaEjecutar = () => useAccion(() => api<{ pagosConciliados: number; enviosEnRiesgo: number; despublicadas: number }>('POST', '/admin/tareas'));
export const useComunidadCrear = () => useAccion((d: object) => api('POST', '/admin/comunidades', d));
export const useUsuarioCrear = () => useAccion((d: object) => api('POST', '/admin/usuarios', d));
