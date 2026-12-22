import { create } from 'zustand';
import { api } from '../services/api';
import { armar, guardarLocal, leerLocal, ponerLocal } from '../services/carrito';
import type { Carrito, ItemCarrito } from '../services/tipos';

interface Estado extends Carrito {
  enServidor: boolean; abierto: boolean;
  poner(item: ItemCarrito, cantidad: number): Promise<void>;
  recargar(): Promise<void>; unir(): Promise<void>; soltar(): void; abrir(abierto: boolean): void;
}
export const useCarrito = create<Estado>((set, get) => ({
  ...leerLocal(), enServidor: false, abierto: false,
  async poner(item, cantidad) {
    if (get().enServidor) return set(await api<Carrito>('PUT', `/carrito/${item.productoId}`, { cantidad }));
    const c = ponerLocal(get(), item, cantidad);
    guardarLocal(c);
    set(c);
  },
  async recargar() { if (get().enServidor) set(await api<Carrito>('GET', '/carrito')); },
  async unir() {
    const items = leerLocal().items.map(({ productoId, cantidad }) => ({ productoId, cantidad }));
    const c = items.length ? await api<Carrito>('POST', '/carrito/fusionar', { items }) : await api<Carrito>('GET', '/carrito');
    guardarLocal(armar([]));
    set({ ...c, enServidor: true });
  },
  soltar() { set({ ...leerLocal(), enServidor: false, abierto: false }); },
  abrir(abierto) { set({ abierto }); },
}));
