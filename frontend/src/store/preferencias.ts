import { create } from 'zustand';

interface Preferencias { usd: boolean; alternarUsd(): void }
export const usePreferencias = create<Preferencias>((set, get) => ({
  usd: localStorage.getItem('amaru-usd') === '1',
  alternarUsd() { const usd = !get().usd; localStorage.setItem('amaru-usd', usd ? '1' : '0'); set({ usd }); },
}));
