import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Experiencia, Producto } from '../domain/catalogo';
import { Artesano, Comunidad, Consentimiento, DocumentoArtesano } from '../domain/comunidad';
import { noEncontrado, prohibido } from '../domain/errores';
import { FileStorage } from '../domain/puertos';
import { validarDocumento } from '../infrastructure/archivos';
import { Actor, Bitacora, Notificaciones, bloquear, consentimientoVigente } from './soporte.service';

@Injectable()
export class ArtesanosService {
  constructor(private readonly ds: DataSource, private readonly archivos: FileStorage, private readonly bitacora: Bitacora, private readonly avisos: Notificaciones) {}

  async miPerfil(actor: Actor) {
    const a = await this.ds.manager.findOne(Artesano, { where: { usuarioId: actor.id }, relations: { comunidad: true, documentos: true } });
    if (!a) throw noEncontrado('tu perfil de artesano');
    const consentimiento = await consentimientoVigente(this.ds.manager, a.comunidadId);
    return { ...a, documentos: a.documentos!.map(({ id, tipo, creadoEn }) => ({ id, tipo, creadoEn })), consentimientoVigenteHasta: consentimiento?.vigenteHasta ?? null };
  }
  async actualizarPerfil(actor: Actor, d: Partial<Artesano>) {
    const a = await this.ds.manager.findOneByOrFail(Artesano, { usuarioId: actor.id });
    await this.ds.manager.save(Object.assign(a, d));
    return this.miPerfil(actor);
  }
  async subirDocumento(actor: Actor, tipo: DocumentoArtesano['tipo'], archivo?: Express.Multer.File) {
    const { extension } = validarDocumento(archivo);
    const clave = await this.archivos.subir(archivo!.buffer, extension, 'privado');
    await this.ds.transaction(async (em) => {
      const a = await em.findOneOrFail(Artesano, { where: { usuarioId: actor.id }, lock: { mode: 'pessimistic_write' } });
      a.reenviarSolicitud();
      await em.save(a);
      await em.insert(DocumentoArtesano, { artesanoId: a.id, tipo, archivoUrl: clave });
      await this.avisos.encolarARol(em, 'ADMINISTRADOR', 'SOLICITUD', 'Nueva documentación de un artesano', `${actor.nombre} envió documentos para su verificación.`);
    });
    this.avisos.despachar();
    return this.miPerfil(actor);
  }
  async publico(id: string) {
    const a = await this.ds.manager.findOne(Artesano, { where: { id, estado: 'VERIFICADO' }, relations: { usuario: true, comunidad: true } });
    if (!a) throw noEncontrado('al artesano');
    return { id: a.id, nombre: a.usuario!.nombre, biografia: a.biografia, especialidad: a.especialidad, fotoUrl: a.fotoUrl, comunidad: a.comunidad };
  }

  // ---------- Comunidades ----------
  comunidades() {
    return this.ds.query(`SELECT c.id, c.nombre, c.pueblo, c.region, c.historia, c.imagen_url "imagenUrl", c.permite_recojo "permiteRecojo",
      (SELECT count(*)::int FROM artesano a WHERE a.comunidad_id = c.id AND a.estado = 'VERIFICADO') artesanos,
      (SELECT count(*)::int FROM producto p WHERE p.comunidad_id = c.id AND p.estado = 'PUBLICADO') productos,
      (SELECT count(*)::int FROM experiencia e WHERE e.comunidad_id = c.id AND e.estado = 'PUBLICADO') experiencias
      FROM comunidad c ORDER BY c.nombre`);
  }
  async comunidad(id: string) {
    const c = (await this.comunidades()).find((x: Comunidad) => x.id === id);
    if (!c) throw noEncontrado('la comunidad');
    const artesanos = await this.ds.query(`SELECT a.id, u.nombre, a.especialidad, a.foto_url "fotoUrl" FROM artesano a JOIN usuario u ON u.id = a.usuario_id WHERE a.comunidad_id = $1 AND a.estado = 'VERIFICADO' ORDER BY u.nombre`, [id]);
    return { ...c, listaArtesanos: artesanos };
  }

  // ---------- Consentimiento comunitario (RN-05) ----------
  private exigirAmbito(actor: Actor, comunidadId: string) {
    if (actor.rol === 'COORDINADOR' && actor.comunidadId !== comunidadId) throw prohibido('Solo puedes gestionar tu comunidad.');
  }
  async consentimientos(actor: Actor) {
    const lista = await this.ds.manager.find(Consentimiento, { where: actor.rol === 'COORDINADOR' ? { comunidadId: actor.comunidadId! } : {}, order: { creadoEn: 'DESC' } });
    return lista.map(({ documentoUrl: _, ...c }) => ({ ...c, vigente: lista.find((x) => x.id === c.id)!.estaVigente() }));
  }
  async registrarConsentimiento(actor: Actor, d: { vigenteDesde: string; vigenteHasta: string }, archivo?: Express.Multer.File) {
    const { extension } = validarDocumento(archivo);
    const documentoUrl = await this.archivos.subir(archivo!.buffer, extension, 'privado');
    await this.ds.transaction(async (em) => {
      const c = await em.save(em.create(Consentimiento, { ...d, comunidadId: actor.comunidadId!, documentoUrl, estado: 'PENDIENTE' }));
      await this.bitacora.registrar(em, actor, 'REGISTRAR_CONSENTIMIENTO', 'consentimiento', c.id, null, d);
    });
    return this.consentimientos(actor);
  }
  async validarConsentimiento(actor: Actor, id: string) {
    await this.ds.transaction(async (em) => {
      const c = await bloquear(em, Consentimiento, id, 'el acuerdo');
      this.exigirAmbito(actor, c.comunidadId);
      c.validar(actor.id);
      await em.save(c);
      await this.bitacora.registrar(em, actor, 'VALIDAR_CONSENTIMIENTO', 'consentimiento', id, { estado: 'PENDIENTE' }, { estado: c.estado });
    });
    return this.consentimientos(actor);
  }
  async retirarConsentimiento(actor: Actor, id: string, motivo: string) {
    await this.ds.transaction(async (em) => {
      const c = await bloquear(em, Consentimiento, id, 'el acuerdo');
      this.exigirAmbito(actor, c.comunidadId);
      c.retirar(motivo);
      await em.save(c);
      await this.bitacora.registrar(em, actor, 'RETIRAR_CONSENTIMIENTO', 'consentimiento', id, { estado: 'VIGENTE' }, { estado: c.estado, motivo });
      // La decisión es de la comunidad, no de un documento: alcanza a cualquier otro acuerdo vigente
      for (const otro of await em.find(Consentimiento, { where: { comunidadId: c.comunidadId, estado: 'VIGENTE' }, lock: { mode: 'pessimistic_write' } })) {
        otro.retirar(motivo);
        await em.save(otro);
        await this.bitacora.registrar(em, actor, 'RETIRAR_CONSENTIMIENTO', 'consentimiento', otro.id, { estado: 'VIGENTE' }, { estado: otro.estado, motivo });
      }
    });
    await this.despublicarSinConsentimiento(actor);
    return this.consentimientos(actor);
  }
  /** RN-05: retira del catálogo lo que se quedó sin consentimiento vigente. */
  async despublicarSinConsentimiento(actor: Actor | null = null) {
    const total = await this.ds.transaction(async (em) => {
      let total = 0;
      for (const comunidad of await em.find(Comunidad)) {
        let n = 0;
        if (await consentimientoVigente(em, comunidad.id)) continue;
        for (const [C, entidad] of [[Producto, 'producto'], [Experiencia, 'experiencia']] as const) {
          const lista = await em.find(C as typeof Producto, { where: { comunidadId: comunidad.id, estado: 'PUBLICADO' }, lock: { mode: 'pessimistic_write' } });
          for (const p of lista) {
            p.despublicar('La comunidad no tiene un acuerdo de consentimiento vigente.');
            await em.save(p);
            await this.bitacora.registrar(em, actor, 'DESPUBLICAR', entidad, p.id, { estado: 'PUBLICADO' }, { estado: p.estado, regla: 'RN-05' });
            const a = await em.findOneByOrFail(Artesano, { id: p.artesanoId });
            await this.avisos.encolar(em, a.usuarioId, 'DESPUBLICADO', `«${p.nombre}» dejó de estar visible`, p.observacion!);
            n++;
          }
        }
        if (n) await this.avisos.encolarARol(em, 'ADMINISTRADOR', 'DESPUBLICADO', `Contenido despublicado: ${comunidad.nombre}`, 'La comunidad no tiene un acuerdo de consentimiento vigente.');
        total += n;
      }
      return total;
    });
    this.avisos.despachar();
    return total;
  }
  async documentoConsentimiento(actor: Actor, id: string) {
    const c = await this.ds.manager.findOneBy(Consentimiento, { id });
    if (!c) throw noEncontrado('el acuerdo');
    this.exigirAmbito(actor, c.comunidadId);
    return c.documentoUrl;
  }
}
