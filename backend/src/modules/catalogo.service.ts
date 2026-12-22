import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In, MoreThanOrEqual } from 'typeorm';
import { ContextoPublicacion, CupoFecha, Experiencia, Foto, Producto } from '../domain/catalogo';
import { Artesano } from '../domain/comunidad';
import { conflicto, noEncontrado, prohibido, regla } from '../domain/errores';
import { DetallePedido } from '../domain/pedido';
import { FileStorage } from '../domain/puertos';
import { fechaLima } from '../domain/reglas';
import { Reserva } from '../domain/reserva';
import { validarDocumento, validarImagen } from '../infrastructure/archivos';
import { Actor, Bitacora, Notificaciones, bloquear, consentimientoVigente } from './soporte.service';

export type TipoPublicacion = 'productos' | 'experiencias';
const CLASE = { productos: Producto, experiencias: Experiencia } as const;
const TABLA = { productos: 'producto', experiencias: 'experiencia' } as const;
const MAX_FOTOS = 10;
type Ficha = Producto | Experiencia;

export interface FiltrosCatalogo {
  q?: string; tipo?: string; comunidad?: string; artesano?: string; categoria?: string; material?: string; tecnica?: string;
  precioMin?: number; precioMax?: number; disponibles?: boolean; orden?: 'recientes' | 'precio_asc' | 'precio_desc'; pagina?: number;
}
const POR_PAGINA = 12;

/** Datos necesarios para decidir si algo es publicable. */
export async function contextoPublicacion(em: EntityManager, tipo: TipoPublicacion, p: Ficha): Promise<ContextoPublicacion> {
  const artesano = await em.findOneByOrFail(Artesano, { id: p.artesanoId });
  const totalFotos = await em.countBy(Foto, tipo === 'productos' ? { productoId: p.id } : { experienciaId: p.id });
  return { artesano, totalFotos, consentimiento: await consentimientoVigente(em, p.comunidadId ?? artesano.comunidadId) };
}

@Injectable()
export class CatalogoService {
  constructor(private readonly ds: DataSource, private readonly archivos: FileStorage, private readonly bitacora: Bitacora, private readonly avisos: Notificaciones) {}

  // ---------- Consulta pública ----------
  async buscar(tipo: TipoPublicacion, f: FiltrosCatalogo) {
    const params: unknown[] = [];
    const $ = (v: unknown) => `$${params.push(v)}`;
    const w = [`p.estado = 'PUBLICADO'`];
    if (f.q) {
      const q = $(`%${f.q.replace(/[\\%_]/g, '\\$&')}%`);
      w.push(`(p.nombre ILIKE ${q} OR p.descripcion ILIKE ${q} OR p.material ILIKE ${q} OR p.tecnica ILIKE ${q} OR c.nombre ILIKE ${q} OR c.pueblo ILIKE ${q} OR u.nombre ILIKE ${q})`);
    }
    if (f.comunidad) w.push(`p.comunidad_id = ${$(f.comunidad)}`);
    if (f.artesano) w.push(`p.artesano_id = ${$(f.artesano)}`);
    for (const campo of ['categoria', 'material', 'tecnica'] as const) if (f[campo]) w.push(`p.${campo} = ${$(f[campo])}`);
    if (f.tipo && tipo === 'productos') w.push(`p.tipo = ${$(f.tipo)}`);
    if (f.precioMin !== undefined) w.push(`p.precio >= ${$(f.precioMin)}`);
    if (f.precioMax !== undefined) w.push(`p.precio <= ${$(f.precioMax)}`);
    if (f.disponibles) {
      w.push(tipo === 'productos' ? `(p.tipo = 'DIGITAL' OR p.stock > 0)`
        : `EXISTS (SELECT 1 FROM cupo_fecha cf WHERE cf.experiencia_id = p.id AND cf.habilitado AND cf.cupos_libres > 0 AND cf.fecha > current_date)`);
    }
    const orden = { recientes: 'p.publicado_en DESC NULLS LAST', precio_asc: 'p.precio', precio_desc: 'p.precio DESC' }[f.orden ?? 'recientes'];
    const desde = `FROM ${TABLA[tipo]} p JOIN comunidad c ON c.id = p.comunidad_id JOIN artesano a ON a.id = p.artesano_id JOIN usuario u ON u.id = a.usuario_id WHERE ${w.join(' AND ')}`;
    const pagina = f.pagina ?? 1;
    const filtrosParams = [...params];
    const [filas, [{ total }], opciones] = await Promise.all([
      this.ds.query(`SELECT ${this.columnas(tipo)} ${desde} ORDER BY ${orden}, p.id LIMIT ${POR_PAGINA} OFFSET ${$((pagina - 1) * POR_PAGINA)}`, params),
      this.ds.query(`SELECT count(*)::int total ${desde}`, filtrosParams),
      this.opciones(tipo),
    ]);
    return { items: filas, total, pagina, porPagina: POR_PAGINA, opciones };
  }
  private columnas(tipo: TipoPublicacion) {
    const fk = tipo === 'productos' ? 'producto_id' : 'experiencia_id';
    const resenas = tipo === 'productos' ? 'FROM resena r WHERE r.producto_id = p.id' : 'FROM resena r JOIN reserva rs ON rs.id = r.reserva_id WHERE rs.experiencia_id = p.id';
    return `p.id, p.nombre, p.precio::float8 precio, p.categoria, p.material, p.tecnica,
      ${tipo === 'productos' ? 'p.tipo, p.stock' : 'p.duracion_minutos "duracionMinutos", p.aforo'},
      json_build_object('id', c.id, 'nombre', c.nombre, 'pueblo', c.pueblo) comunidad,
      json_build_object('id', a.id, 'nombre', u.nombre) artesano,
      (SELECT coalesce(json_agg(json_build_object('id', f.id, 'url', f.url, 'textoAlt', f.texto_alt) ORDER BY f.orden, f.creado_en), '[]') FROM foto f WHERE f.${fk} = p.id) fotos,
      (SELECT json_build_object('promedio', round(avg(r.valoracion), 1)::float8, 'total', count(*)::int) ${resenas} AND r.estado = 'PUBLICADA') valoracion`;
  }
  private async opciones(tipo: TipoPublicacion) {
    const [o] = await this.ds.query(`SELECT coalesce(json_agg(DISTINCT p.categoria), '[]') categorias, coalesce(json_agg(DISTINCT p.material), '[]') materiales,
      coalesce(json_agg(DISTINCT p.tecnica), '[]') tecnicas, max(p.precio)::float8 "precioMaximo" FROM ${TABLA[tipo]} p WHERE p.estado = 'PUBLICADO'`);
    return o;
  }
  async ficha(tipo: TipoPublicacion, id: string) {
    const extra = tipo === 'productos' ? 'p.dimensiones, p.peso_gramos "pesoGramos"'
      : 'p.itinerario, p.requisitos, p.incluye, p.no_incluye "noIncluye", p.punto_encuentro "puntoEncuentro"';
    const [f] = await this.ds.query(`SELECT ${this.columnas(tipo)}, p.descripcion, p.historia, ${extra}, a.biografia "artesanoBiografia", a.especialidad "artesanoEspecialidad", c.permite_recojo "permiteRecojo"
      FROM ${TABLA[tipo]} p JOIN comunidad c ON c.id = p.comunidad_id JOIN artesano a ON a.id = p.artesano_id JOIN usuario u ON u.id = a.usuario_id
      WHERE p.id = $1 AND p.estado = 'PUBLICADO'`, [id]);
    if (!f) throw noEncontrado(tipo === 'productos' ? 'esta pieza' : 'esta experiencia');
    const cond = tipo === 'productos' ? 'r.producto_id = $1' : 'rs.experiencia_id = $1';
    f.resenas = await this.ds.query(`SELECT r.id, r.valoracion, r.comentario, r.creado_en "creadoEn", split_part(u.nombre, ' ', 1) autor
      FROM resena r JOIN usuario u ON u.id = r.autor_id LEFT JOIN reserva rs ON rs.id = r.reserva_id WHERE ${cond} AND r.estado = 'PUBLICADA' ORDER BY r.creado_en DESC LIMIT 50`, [id]);
    return f;
  }

  // ---------- Gestión del artesano (CU-02) ----------
  mias(actor: Actor, tipo: TipoPublicacion) {
    return this.ds.manager.find(CLASE[tipo] as typeof Producto, { where: { artesanoId: actor.artesanoId! }, relations: { fotos: true }, order: { creadoEn: 'DESC', fotos: { orden: 'ASC' } } });
  }
  private async propia(em: EntityManager, tipo: TipoPublicacion, actor: Actor, id: string): Promise<Ficha> {
    const p = await bloquear<Ficha>(em, CLASE[tipo] as never, id, 'la publicación');
    if (p.artesanoId !== actor.artesanoId) throw prohibido('Esta publicación es de otro artesano.');
    return p;
  }
  async miFicha(actor: Actor, tipo: TipoPublicacion, id: string) {
    const f = (await this.mias(actor, tipo)).find((p) => p.id === id);
    if (!f) throw noEncontrado('la publicación');
    return f;
  }
  async crear(actor: Actor, tipo: TipoPublicacion, d: Partial<Producto & Experiencia>) {
    const artesano = await this.ds.manager.findOneByOrFail(Artesano, { id: actor.artesanoId! });
    artesano.exigirVerificado();
    const p = this.ds.manager.create(CLASE[tipo] as typeof Producto, { ...d, artesanoId: artesano.id, estado: 'BORRADOR' });
    await this.ds.manager.save(p);
    return this.miFicha(actor, tipo, p.id);
  }
  async editar(actor: Actor, tipo: TipoPublicacion, id: string, d: Partial<Producto & Experiencia>) {
    await this.ds.transaction(async (em) => {
      const p = await this.propia(em, tipo, actor, id);
      const previo: Record<string, unknown> = {};
      const cambios = Object.entries(d).filter(([k, v]) => v !== undefined && JSON.stringify((p as never)[k]) !== JSON.stringify(v));
      if (!cambios.length) return;
      for (const [k] of cambios) previo[k] = (p as never)[k];
      // Precio y stock son decisión directa del artesano; el resto del contenido se vuelve a revisar
      const contenido = cambios.some(([k]) => k !== 'precio' && k !== 'stock');
      if (p instanceof Experiencia && contenido) {
        const vivas = await em.countBy(Reserva, { experienciaId: id, estado: 'CONFIRMADA' });
        if (!p.esEditable(vivas)) throw conflicto('CON_RESERVAS', 'Hay reservas confirmadas: solo puedes cambiar el precio hasta que se realicen.');
      }
      Object.assign(p, Object.fromEntries(cambios));
      if (contenido) p.contenidoModificado();
      if (p.estado !== 'BORRADOR' && (!p.comunidadId || !p.material?.trim() || !p.tecnica?.trim())) {
        throw regla('RN-03', 'PUBLICACION_INCOMPLETA', 'Comunidad, material y técnica son obligatorios.', p.datosFaltantes(99));
      }
      await em.save(p);
      await this.bitacora.registrar(em, actor, 'EDITAR', TABLA[tipo], id, previo, { ...Object.fromEntries(cambios), estado: p.estado });
    });
    return this.miFicha(actor, tipo, id);
  }
  async eliminar(actor: Actor, tipo: TipoPublicacion, id: string) {
    const fotos = await this.ds.transaction(async (em) => {
      const p = await this.propia(em, tipo, actor, id);
      const usada = tipo === 'productos' ? await em.existsBy(DetallePedido, { productoId: id }) : await em.existsBy(Reserva, { experienciaId: id });
      if (usada) throw conflicto('CON_OPERACIONES', 'Ya tiene pedidos o reservas: puedes retirarla del catálogo, pero no eliminarla.');
      const lista = await em.findBy(Foto, tipo === 'productos' ? { productoId: id } : { experienciaId: id });
      await em.delete(CLASE[tipo], { id: p.id });
      await this.bitacora.registrar(em, actor, 'ELIMINAR', TABLA[tipo], id, { nombre: p.nombre, estado: p.estado });
      return lista;
    });
    for (const f of fotos) await this.borrarFoto(f.url);
  }
  private async borrarFoto(url: string) {
    if (url.startsWith('/archivos/')) await this.archivos.borrar(`publico/${url.slice('/archivos/'.length)}`);
  }
  async subirFotos(actor: Actor, tipo: TipoPublicacion, id: string, archivos: Express.Multer.File[] = [], textoAlt?: string) {
    const tipos = archivos.map((a) => validarImagen(a));
    if (!archivos.length) validarImagen(undefined);
    const subidas: string[] = [];
    try {
      for (const [i, a] of archivos.entries()) subidas.push(await this.archivos.subir(a.buffer, tipos[i].extension, 'publico'));
      await this.ds.transaction(async (em) => {
        const p = await this.propia(em, tipo, actor, id);
        const dueno = tipo === 'productos' ? { productoId: id } : { experienciaId: id };
        const n = await em.countBy(Foto, dueno);
        if (n + archivos.length > MAX_FOTOS) throw conflicto('DEMASIADAS_FOTOS', `Puedes subir hasta ${MAX_FOTOS} fotografías.`);
        for (const [i, a] of archivos.entries()) {
          await em.insert(Foto, { ...dueno, url: this.archivos.obtenerUrl(subidas[i]), textoAlt: textoAlt?.trim() || `${p.nombre}, foto ${n + i + 1}`, mime: tipos[i].mime, tamanoBytes: a.size, orden: n + i });
        }
        p.contenidoModificado();
        await em.save(p);
      });
    } catch (e) {
      for (const clave of subidas) await this.archivos.borrar(clave);
      throw e;
    }
    return this.miFicha(actor, tipo, id);
  }
  async quitarFoto(actor: Actor, tipo: TipoPublicacion, id: string, fotoId: string) {
    const url = await this.ds.transaction(async (em) => {
      const p = await this.propia(em, tipo, actor, id);
      const f = await em.findOneBy(Foto, { id: fotoId, ...(tipo === 'productos' ? { productoId: id } : { experienciaId: id }) });
      if (!f) throw noEncontrado('la foto');
      await em.delete(Foto, { id: fotoId });
      p.contenidoModificado();
      await em.save(p);
      return f.url;
    });
    await this.borrarFoto(url);
    return this.miFicha(actor, tipo, id);
  }
  async subirArchivoDigital(actor: Actor, id: string, archivo?: Express.Multer.File) {
    const { extension } = validarDocumento(archivo);
    const clave = await this.archivos.subir(archivo!.buffer, extension, 'privado');
    await this.ds.transaction(async (em) => {
      const p = (await this.propia(em, 'productos', actor, id)) as Producto;
      if (p.tipo !== 'DIGITAL') throw conflicto('NO_ES_DIGITAL', 'Solo los productos digitales llevan archivo.');
      p.archivoDigitalUrl = clave;
      p.contenidoModificado();
      await em.save(p);
    });
    return this.miFicha(actor, 'productos', id);
  }
  async publicar(actor: Actor, tipo: TipoPublicacion, id: string) {
    await this.ds.transaction(async (em) => {
      const p = await this.propia(em, tipo, actor, id);
      const antes = p.estado;
      p.enviarARevision(await contextoPublicacion(em, tipo, p));
      await em.save(p);
      await this.bitacora.registrar(em, actor, 'ENVIAR_A_REVISION', TABLA[tipo], id, { estado: antes }, { estado: p.estado });
      await this.avisos.encolar(em, actor.id, 'PUBLICACION', `«${p.nombre}» está en revisión`, 'Recibimos tu publicación. Te avisaremos cuando el equipo la revise.');
      await this.avisos.encolarARol(em, 'ADMINISTRADOR', 'PUBLICACION', `Publicación por revisar: ${p.nombre}`, `${actor.nombre} envió una publicación a revisión.`);
    });
    this.avisos.despachar();
    return this.miFicha(actor, tipo, id);
  }
  async retirar(actor: Actor, tipo: TipoPublicacion, id: string) {
    await this.ds.transaction(async (em) => {
      const p = await this.propia(em, tipo, actor, id);
      const antes = p.estado;
      p.despublicar('Retirada por el artesano.');
      await em.save(p);
      await this.bitacora.registrar(em, actor, 'DESPUBLICAR', TABLA[tipo], id, { estado: antes }, { estado: p.estado });
    });
    return this.miFicha(actor, tipo, id);
  }

  // ---------- Calendario (CU-10) ----------
  async calendario(experienciaId: string, actor?: Actor) {
    const e = await this.ds.manager.findOneBy(Experiencia, { id: experienciaId });
    const gestiona = !!e && !!actor && ((actor.rol === 'COORDINADOR' && actor.comunidadId === e.comunidadId) || actor.artesanoId === e.artesanoId);
    if (!e || (e.estado !== 'PUBLICADO' && !gestiona)) throw noEncontrado('esta experiencia');
    const cupos = await this.ds.manager.find(CupoFecha, { where: { experienciaId, fecha: MoreThanOrEqual(fechaLima(new Date())) }, order: { fecha: 'ASC' } });
    return cupos.map((c) => ({
      id: c.id, fecha: c.fecha, horaInicio: c.horaInicio.slice(0, 5), cuposTotales: c.cuposTotales,
      cuposLibres: c.cupoDisponible(), habilitado: c.habilitado, disponible: c.cupoDisponible() > 0,
    }));
  }
  /** El coordinador declara la capacidad de una o varias fechas (RN-06). */
  async declararCupos(actor: Actor, experienciaId: string, d: { fechas: string[]; cupos: number; horaInicio: string; habilitado: boolean }) {
    await this.ds.transaction(async (em) => {
      const e = await em.findOneBy(Experiencia, { id: experienciaId });
      if (!e) throw noEncontrado('la experiencia');
      if (e.comunidadId !== actor.comunidadId) throw prohibido('Solo puedes gestionar experiencias de tu comunidad.');
      const hoy = fechaLima(new Date());
      for (const fecha of [...new Set(d.fechas)].sort()) {
        if (fecha < hoy) throw regla('RN-06', 'FECHA_PASADA', 'No puedes declarar cupos en fechas pasadas.');
        const c = (await em.findOne(CupoFecha, { where: { experienciaId, fecha }, lock: { mode: 'pessimistic_write' } })) ?? em.create(CupoFecha, { experienciaId, fecha });
        const ocupados = (c.cuposTotales ?? 0) - (c.cuposLibres ?? 0);
        if (ocupados && c.horaInicio.slice(0, 5) !== d.horaInicio) throw conflicto('CUPOS_OCUPADOS', `El ${fecha} ya tiene reservas: no puedes cambiar la hora.`);
        c.redefinir(d.cupos, e.aforo);
        Object.assign(c, { horaInicio: d.horaInicio, habilitado: d.habilitado, declaradoPor: actor.id });
        await em.save(c);
      }
      await this.bitacora.registrar(em, actor, 'DECLARAR_CUPOS', 'experiencia', experienciaId, null, d);
    });
    return this.calendario(experienciaId, actor);
  }
  async deMiComunidad(actor: Actor) {
    return this.ds.manager.find(Experiencia, { where: { comunidadId: actor.comunidadId!, estado: In(['PUBLICADO', 'PENDIENTE_APROBACION', 'DESPUBLICADO']) }, relations: { fotos: true }, order: { nombre: 'ASC' } });
  }
}
