import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { Experiencia, Producto } from '../domain/catalogo';
import { Artesano, Comunidad, DocumentoArtesano } from '../domain/comunidad';
import { conflicto, noEncontrado } from '../domain/errores';
import { AuthService } from './auth.service';
import { TipoPublicacion, contextoPublicacion } from './catalogo.service';
import { Actor, Bitacora, Notificaciones, bloquear, consentimientoVigente } from './soporte.service';

const CLASE = { productos: Producto, experiencias: Experiencia } as const;

/** CU-07 */
@Injectable()
export class AdminService {
  constructor(private readonly ds: DataSource, private readonly auth: AuthService, private readonly bitacora: Bitacora, private readonly avisos: Notificaciones) {}

  async bandeja() {
    const em = this.ds.manager;
    const solicitudes = await em.find(Artesano, { where: { estado: In(['PENDIENTE', 'OBSERVADO']) }, relations: { usuario: true, comunidad: true, documentos: true }, order: { creadoEn: 'ASC' } });
    const publicaciones = [];
    for (const tipo of ['productos', 'experiencias'] as const) {
      const lista = await em.find(CLASE[tipo] as typeof Producto, { where: { estado: 'PENDIENTE_APROBACION' }, relations: { fotos: true, artesano: { usuario: true }, comunidad: true }, order: { creadoEn: 'ASC', fotos: { orden: 'ASC' } } });
      for (const p of lista) {
        const { artesano, ...resto } = p;
        const c = await contextoPublicacion(em, tipo, p);
        publicaciones.push({ ...resto, tipoPublicacion: tipo, artesano: { id: artesano!.id, nombre: artesano!.usuario!.nombre }, cumple: {
          'RN-01': artesano!.estado === 'VERIFICADO', 'RN-03': !Object.keys(p.datosFaltantes(c.totalFotos)).length, 'RN-05': !!c.consentimiento,
        } });
      }
    }
    return {
      artesanos: await Promise.all(solicitudes.map(async (a) => ({
        id: a.id, nombre: a.usuario!.nombre, email: a.usuario!.email, telefono: a.usuario!.telefono, comunidad: a.comunidad, estado: a.estado, observacion: a.observacion, especialidad: a.especialidad, creadoEn: a.creadoEn,
        documentos: a.documentos!.map(({ id, tipo, creadoEn }) => ({ id, tipo, creadoEn })), consentimientoVigente: !!(await consentimientoVigente(em, a.comunidadId)),
      }))),
      publicaciones,
    };
  }
  async documento(id: string) {
    const d = await this.ds.manager.findOneBy(DocumentoArtesano, { id });
    if (!d) throw noEncontrado('el documento');
    return d.archivoUrl;
  }
  async resolverArtesano(actor: Actor, id: string, observacion?: string) {
    await this.ds.transaction(async (em) => {
      const a = await bloquear(em, Artesano, id, 'al artesano');
      const antes = a.estado;
      if (observacion) a.observar(observacion);
      else a.verificar(actor.id, await em.findBy(DocumentoArtesano, { artesanoId: id }));
      await em.save(a);
      await this.bitacora.registrar(em, actor, observacion ? 'OBSERVAR_ARTESANO' : 'VERIFICAR_ARTESANO', 'artesano', id, { estado: antes }, { estado: a.estado, observacion });
      await this.avisos.encolar(em, a.usuarioId, 'VERIFICACION', observacion ? 'Tu solicitud tiene observaciones' : 'Tu perfil fue verificado', observacion ?? 'Ya puedes publicar tus artesanías y experiencias en AMARU-MDD.');
    });
    this.avisos.despachar();
    return this.bandeja();
  }
  async resolverPublicacion(actor: Actor, tipo: TipoPublicacion, id: string, observacion?: string) {
    await this.ds.transaction(async (em) => {
      const p = await bloquear<Producto | Experiencia>(em, CLASE[tipo] as never, id, 'la publicación');
      if (observacion) p.observar(observacion);
      else p.aprobar(await contextoPublicacion(em, tipo, p));
      await em.save(p);
      await this.bitacora.registrar(em, actor, observacion ? 'OBSERVAR_PUBLICACION' : 'APROBAR_PUBLICACION', tipo === 'productos' ? 'producto' : 'experiencia', id, { estado: 'PENDIENTE_APROBACION' }, { estado: p.estado, observacion });
      const { usuarioId } = await em.findOneByOrFail(Artesano, { id: p.artesanoId });
      await this.avisos.encolar(em, usuarioId, 'PUBLICACION', observacion ? `«${p.nombre}» necesita correcciones` : `«${p.nombre}» ya está publicada`, observacion ?? 'Tu publicación ya es visible en el catálogo.');
    });
    this.avisos.despachar();
    return this.bandeja();
  }

  async consultarBitacora(f: { entidad?: string; accion?: string; entidadId?: string; pagina?: number }) {
    const params: unknown[] = [];
    const w = ['true'];
    for (const [campo, v] of [['entidad', f.entidad], ['accion', f.accion], ['entidad_id', f.entidadId]]) if (v) w.push(`b.${campo} = $${params.push(v)}`);
    const [{ total }] = await this.ds.query(`SELECT count(*)::int total FROM bitacora_auditoria b WHERE ${w.join(' AND ')}`, params);
    const items = await this.ds.query(`SELECT b.id, b.accion, b.entidad, b.entidad_id "entidadId", b.datos_antes "datosAntes", b.datos_despues "datosDespues", host(b.ip) ip, b.created_at "creadoEn", u.nombre usuario
      FROM bitacora_auditoria b LEFT JOIN usuario u ON u.id = b.usuario_id WHERE ${w.join(' AND ')} ORDER BY b.id DESC LIMIT 30 OFFSET $${params.push(((f.pagina ?? 1) - 1) * 30)}`, params);
    const [opciones] = await this.ds.query(`SELECT coalesce(json_agg(DISTINCT entidad), '[]') entidades, coalesce(json_agg(DISTINCT accion), '[]') acciones FROM bitacora_auditoria`);
    return { items, total, porPagina: 30, opciones };
  }
  async crearComunidad(actor: Actor, d: Partial<Comunidad>) {
    if (await this.ds.manager.existsBy(Comunidad, { nombre: d.nombre })) throw conflicto('COMUNIDAD_EXISTE', 'Ya existe una comunidad con ese nombre.');
    return this.ds.transaction(async (em) => {
      const c = await em.save(em.create(Comunidad, { region: 'Madre de Dios', permiteRecojo: true, ...d }));
      await this.bitacora.registrar(em, actor, 'CREAR', 'comunidad', c.id, null, d);
      return c;
    });
  }
  /** Coordinadores y administradores no se registran solos: los crea un administrador. */
  async crearUsuario(actor: Actor, d: { nombre: string; email: string; clave: string; rol: 'COORDINADOR' | 'ADMINISTRADOR'; comunidadId?: string }) {
    return this.ds.transaction(async (em: EntityManager) => {
      if (d.rol === 'COORDINADOR' && !d.comunidadId) throw noEncontrado('la comunidad');
      const u = await this.auth.crearUsuario(em, d);
      await this.bitacora.registrar(em, actor, 'CREAR', 'usuario', u.id, null, { rol: u.rol, comunidadId: u.comunidadId });
      return { id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, comunidadId: u.comunidadId };
    });
  }
}
