import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import { Artesano, Comunidad, Usuario } from '../domain/comunidad';
import { ErrorDominio, conflicto, noEncontrado } from '../domain/errores';
import { Rol } from '../domain/reglas';
import { Actor, Bitacora } from './soporte.service';

const DIAS_REFRESH = 7;
const huella = (t: string) => createHash('sha256').update(t).digest('hex');
const credenciales = () => new ErrorDominio('NO_AUTENTICADO', 'CREDENCIALES_INVALIDAS', 'El correo o la contraseña no son correctos.');
const sesionVencida = () => new ErrorDominio('NO_AUTENTICADO', 'SESION_VENCIDA', 'Tu sesión venció. Vuelve a ingresar.');
export interface DatosUsuario { nombre: string; email: string; clave: string; telefono?: string; rol: Rol; comunidadId?: string }

@Injectable()
export class AuthService {
  private readonly hashFicticio = argon2.hash(randomBytes(16));
  constructor(private readonly ds: DataSource, private readonly jwt: JwtService, private readonly bitacora: Bitacora) {}

  async crearUsuario(em: EntityManager, d: DatosUsuario) {
    const email = d.email.trim().toLowerCase();
    if (await em.createQueryBuilder(Usuario, 'u').where('lower(u.email) = :email', { email }).getExists()) {
      throw conflicto('CORREO_REGISTRADO', 'Ya existe una cuenta con ese correo.');
    }
    if (d.comunidadId && !(await em.existsBy(Comunidad, { id: d.comunidadId }))) throw noEncontrado('la comunidad');
    return em.save(em.create(Usuario, {
      nombre: d.nombre.trim(), email, telefono: d.telefono, rol: d.rol, activo: true, passwordHash: await argon2.hash(d.clave),
      comunidadId: d.rol === 'COORDINADOR' ? d.comunidadId : null,
    }));
  }
  /** Registro público: solo compradores y artesanos. */
  async registrar(d: DatosUsuario & { rol: 'COMPRADOR' | 'ARTESANO' }) {
    const u = await this.ds.transaction(async (em) => {
      const nuevo = await this.crearUsuario(em, d);
      if (d.rol === 'ARTESANO') {
        await em.save(em.create(Artesano, { usuarioId: nuevo.id, comunidadId: d.comunidadId, estado: 'PENDIENTE' }));
      }
      return nuevo;
    });
    return this.abrirSesion(u.id, randomUUID());
  }
  async ingresar(email: string, clave: string, ip?: string) {
    const u = await this.ds.manager.createQueryBuilder(Usuario, 'u').addSelect('u.passwordHash')
      .where('lower(u.email) = lower(:email)', { email: email.trim() }).getOne();
    // Se verifica siempre un hash para no revelar por el tiempo qué correos existen
    const ok = await argon2.verify(u?.passwordHash ?? (await this.hashFicticio), clave);
    if (!u || !ok || !u.activo) {
      await this.bitacora.registrar(this.ds.manager, u ? ({ id: u.id, ip } as Actor) : null, 'INGRESO_FALLIDO', 'usuario', u?.id ?? null);
      throw credenciales();
    }
    return this.abrirSesion(u.id, randomUUID());
  }
  /** Rota el token. Si se presenta uno ya usado, se revoca toda la familia. */
  async renovar(token?: string) {
    if (!token) throw sesionVencida();
    const familia = await this.ds.transaction(async (em) => {
      const [t] = await em.query('SELECT * FROM refresh_token WHERE token_hash = $1 FOR UPDATE', [huella(token)]);
      if (!t || t.expira_en < new Date()) return null;
      if (t.revocado_en) {
        await em.query('UPDATE refresh_token SET revocado_en = now() WHERE familia_id = $1 AND revocado_en IS NULL', [t.familia_id]);
        return null;
      }
      await em.query('UPDATE refresh_token SET revocado_en = now() WHERE id = $1', [t.id]);
      return t;
    });
    if (!familia) throw sesionVencida();
    return this.abrirSesion(familia.usuario_id, familia.familia_id);
  }
  async salir(token?: string) {
    if (token) await this.ds.query('UPDATE refresh_token SET revocado_en = now() WHERE familia_id = (SELECT familia_id FROM refresh_token WHERE token_hash = $1) AND revocado_en IS NULL', [huella(token)]);
  }
  async perfil(id: string) {
    const u = await this.ds.manager.findOneBy(Usuario, { id });
    if (!u?.activo) throw sesionVencida();
    const artesano = u.rol === 'ARTESANO' ? await this.ds.manager.findOneBy(Artesano, { usuarioId: id }) : null;
    return { id: u.id, nombre: u.nombre, email: u.email, telefono: u.telefono, rol: u.rol, comunidadId: artesano?.comunidadId ?? u.comunidadId ?? null, artesanoId: artesano?.id ?? null };
  }
  private async abrirSesion(usuarioId: string, familia: string) {
    const usuario = await this.perfil(usuarioId);
    const refresh = randomBytes(48).toString('base64url');
    await this.ds.query('INSERT INTO refresh_token (usuario_id, token_hash, familia_id, expira_en) VALUES ($1,$2,$3, now() + make_interval(days => $4))', [usuarioId, huella(refresh), familia, DIAS_REFRESH]);
    const acceso = await this.jwt.signAsync({ sub: usuario.id, rol: usuario.rol, nombre: usuario.nombre, comunidadId: usuario.comunidadId, artesanoId: usuario.artesanoId });
    return { acceso, refresh, usuario };
  }
}
