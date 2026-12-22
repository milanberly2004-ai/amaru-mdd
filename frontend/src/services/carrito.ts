import type { Carrito, ItemCarrito } from './tipos';

/** Carrito del visitante. Al ingresar se une al del servidor, que recalcula precios y stock. */
const CLAVE = 'amaru-carrito';
const redondear = (n: number) => Math.round(n * 100) / 100;
export const armar = (items: ItemCarrito[]): Carrito => {
  const conImporte = items.map((i) => ({ ...i, importe: redondear(i.precio * i.cantidad) }));
  return { items: conImporte, subtotal: redondear(conImporte.reduce((s, i) => s + i.importe, 0)) };
};
export const maximo = (i: Pick<ItemCarrito, 'tipo' | 'stock'>) => (i.tipo === 'DIGITAL' ? 1 : i.stock);
export const piezas = (c: Carrito) => c.items.reduce((s, i) => s + i.cantidad, 0);
export function leerLocal(): Carrito { try { return armar(JSON.parse(localStorage.getItem(CLAVE) ?? '[]')); } catch { return armar([]); } }
export function guardarLocal(c: Carrito) { localStorage.setItem(CLAVE, JSON.stringify(c.items)); }
export function ponerLocal(c: Carrito, item: ItemCarrito, cantidad: number): Carrito {
  const n = Math.min(cantidad, maximo(item));
  const otros = c.items.some((i) => i.productoId === item.productoId) ? c.items.map((i) => (i.productoId === item.productoId ? { ...i, cantidad: n } : i)) : [...c.items, { ...item, cantidad: n }];
  return armar(otros.filter((i) => i.cantidad > 0));
}
