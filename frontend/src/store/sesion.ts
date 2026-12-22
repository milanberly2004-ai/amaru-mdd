import { create } from 'zustand';
import { api, cuandoSePierdaLaSesion, fijarAcceso, renovarSesion } from '../services/api';
import type { Usuario } from '../services/tipos';
import { useCarrito } from './carrito';

const MARCA = 'amaru-sesion'; // solo indica que quizá haya una sesión que recuperar
interface Sesion {
  usuario: Usuario | null; lista: boolean;
  restaurar(): Promise<void>; ingresar(email: string, clave: string): Promise<Usuario>; registrar(d: object): Promise<Usuario>; salir(): Promise<void>;
}
export const useSesion = create<Sesion>((set) => {
  const cerrar = () => { fijarAcceso(null); localStorage.removeItem(MARCA); useCarrito.getState().soltar(); set({ usuario: null }); };
  const abrir = async (usuario: Usuario) => {
    localStorage.setItem(MARCA, '1');
    if (usuario.rol === 'COMPRADOR') await useCarrito.getState().unir().catch(() => undefined);
    set({ usuario });
    return usuario;
  };
  const entrar = async (ruta: string, d: object) => {
    const r = await api<{ acceso: string; usuario: Usuario }>('POST', ruta, d);
    fijarAcceso(r.acceso);
    return abrir(r.usuario);
  };
  cuandoSePierdaLaSesion(cerrar);
  return {
    usuario: null, lista: false,
    async restaurar() {
      if (localStorage.getItem(MARCA)) {
        const u = await renovarSesion().catch(() => null);
        if (u) await abrir(u); else cerrar();
      }
      set({ lista: true });
    },
    ingresar: (email, clave) => entrar('/auth/login', { email, clave }),
    registrar: (d) => entrar('/auth/registro', d),
    async salir() { await api('POST', '/auth/logout').catch(() => undefined); cerrar(); },
  };
});
