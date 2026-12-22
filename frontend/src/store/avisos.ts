import { create } from 'zustand';

interface Avisos { mensaje: string | null; tono: 'ok' | 'error'; mostrar(m: string, tono?: 'ok' | 'error'): void; cerrar(): void }
let reloj: ReturnType<typeof setTimeout>;
export const useAvisos = create<Avisos>((set) => ({
  mensaje: null, tono: 'ok',
  mostrar(mensaje, tono = 'ok') { clearTimeout(reloj); set({ mensaje, tono }); reloj = setTimeout(() => set({ mensaje: null }), 7000); },
  cerrar() { set({ mensaje: null }); },
}));
