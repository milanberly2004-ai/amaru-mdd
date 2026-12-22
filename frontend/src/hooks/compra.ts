import { useEffect, useRef } from 'react';
import { api } from '../services/api';
import type { Cotizacion, Direccion, Elegible, Modalidad, Pago, Pedido, ResenaModerable, Reserva, Zona } from '../services/tipos';
import { useCarrito } from '../store/carrito';
import { useAccion, useConsulta } from './base';

export const useZonaListar = () => useConsulta<Zona[]>('/pedidos/zonas');
export const useDireccionListar = () => useConsulta<Direccion[]>('/pedidos/direcciones');
export const useDireccionGuardar = () => useAccion((d: object) => api<Direccion>('POST', '/pedidos/direcciones', d));
export const usePedidoCotizar = () => useAccion((modalidad: 'ENVIO' | 'RECOJO', departamento?: string) => api<Cotizacion>('POST', '/pedidos/cotizar', { modalidad, departamento }));
export const usePedidoCrear = () => useAccion((modalidad: Modalidad, direccionId?: string) => api<Pedido>('POST', '/pedidos', { modalidad: modalidad === 'DIGITAL' ? 'RECOJO' : modalidad, direccionId }));
export const usePedidoListar = () => useConsulta<Pedido[]>('/pedidos');
export const usePedidoVer = (id: string) => useConsulta<Pedido>(`/pedidos/${id}`);
export const useReservaListar = () => useConsulta<Reserva[]>('/reservas');
export const useReservaCrear = () => useAccion((d: { experienciaId: string; cupoFechaId: string; participantes: number }) => api<Reserva>('POST', '/reservas', d));
export const useCancelacionVer = (id: string | null) => useConsulta<{ porcentaje: number; monto: number }>(id && `/reservas/${id}/cancelacion`);
export const useReservaCancelar = () => useAccion((id: string, d: { aceptaSinReembolso?: boolean; motivo?: string }) => api<Reserva>('POST', `/reservas/${id}/cancelar`, d));
export const useResenaElegibles = () => useConsulta<Elegible[]>('/resenas/elegibles');
export const useResenaMias = () => useConsulta<ResenaModerable[]>('/resenas/mias');
export const useResenaGuardar = () => useAccion((id: string | null, d: object) => (id ? api('PATCH', `/resenas/${id}`, d) : api('POST', '/resenas', d)));

/** Inicia el cobro y lleva a la pasarela. Si la red falla, el reintento usa la misma clave y no cobra dos veces. */
export function usePagoIniciar() {
  const claves = useRef<Record<string, string>>({});
  return useAccion(async (destino: { pedidoId?: string | null; reservaId?: string | null }) => {
    const id = (destino.pedidoId ?? destino.reservaId)!;
    claves.current[id] ??= crypto.randomUUID();
    const pago = await api<Pago>('POST', `/${destino.pedidoId ? 'pedidos' : 'reservas'}/${id}/pagar`, undefined, { 'Idempotency-Key': claves.current[id] });
    delete claves.current[id];
    window.location.assign(pago.urlPago ?? `/pago/${pago.id}`);
    return pago;
  });
}
/** Espera la confirmación de la pasarela consultando cada dos segundos. */
export function usePagoSeguir(id: string) {
  const consulta = useConsulta<Pago>(`/pagos/${id}`);
  const { datos, cargando, recargar } = consulta;
  const final = datos?.estado === 'AUTORIZADO' || datos?.estado === 'RECHAZADO';
  useEffect(() => { if (final || cargando) return; const t = setTimeout(recargar, 2000); return () => clearTimeout(t); }, [final, cargando, recargar]);
  useEffect(() => { if (datos?.estado === 'AUTORIZADO') void useCarrito.getState().recargar(); }, [datos?.estado]);
  return { ...consulta, final };
}
