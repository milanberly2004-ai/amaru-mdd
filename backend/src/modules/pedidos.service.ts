import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Producto } from '../domain/catalogo';
import { Comision } from '../domain/comision';
import { Artesano, Usuario } from '../domain/comunidad';
import { ErrorDominio, conflicto, noEncontrado, regla } from '../domain/errores';
import { Pago } from '../domain/pago';
import { DetallePedido, Envio, EventoEnvio, Modalidad, Pedido } from '../domain/pedido';
import { FileStorage } from '../domain/puertos';
import { exigirComprador, sumar, sumarDiasHabiles } from '../domain/reglas';
import { CarritoItem, Direccion } from '../domain/sistema';
import { config } from '../infrastructure/config';
import { Actor, Bitacora, Configuracion, Notificaciones, bloquear, bloquearVarios, nuevoCodigo } from './soporte.service';

export interface DatosEntrega { modalidad: 'ENVIO' | 'RECOJO'; departamento?: string }

@Injectable()
export class PedidosService {
  constructor(private readonly ds: DataSource, private readonly cfg: Configuracion, private readonly bitacora: Bitacora, private readonly avisos: Notificaciones, private readonly archivos: FileStorage) {}

  // ---------- Carrito ----------
  async carrito(usuarioId: string, em: EntityManager = this.ds.manager) {
    const items = await em.query(`SELECT p.id "productoId", p.nombre, p.precio::float8 precio, p.tipo, p.stock, ci.cantidad, a.id "artesanoId", u.nombre artesano,
        c.id "comunidadId", c.nombre comunidad, c.permite_recojo "permiteRecojo",
        (p.estado = 'PUBLICADO' AND a.estado = 'VERIFICADO') publicado,
        (SELECT f.url FROM foto f WHERE f.producto_id = p.id ORDER BY f.orden LIMIT 1) foto
      FROM carrito_item ci JOIN producto p ON p.id = ci.producto_id JOIN artesano a ON a.id = p.artesano_id JOIN usuario u ON u.id = a.usuario_id
      JOIN comunidad c ON c.id = p.comunidad_id WHERE ci.usuario_id = $1 ORDER BY ci.agregado_en, p.id`, [usuarioId]);
    for (const i of items) {
      i.disponible = i.publicado && (i.tipo === 'DIGITAL' || i.stock >= i.cantidad);
      i.importe = sumar(Array(i.cantidad).fill(i.precio));
    }
    return { items, subtotal: sumar(items.map((i: { importe: number }) => i.importe)) };
  }
  async ponerEnCarrito(usuarioId: string, productoId: string, cantidad: number) {
    if (cantidad <= 0) await this.ds.manager.delete(CarritoItem, { usuarioId, productoId });
    else {
      if (!(await this.ds.manager.existsBy(Producto, { id: productoId, estado: 'PUBLICADO' }))) throw noEncontrado('esta pieza');
      await this.ds.query(`INSERT INTO carrito_item (usuario_id, producto_id, cantidad) VALUES ($1,$2,$3)
        ON CONFLICT (usuario_id, producto_id) DO UPDATE SET cantidad = EXCLUDED.cantidad`, [usuarioId, productoId, cantidad]);
    }
    return this.carrito(usuarioId);
  }
  /** Al iniciar sesión, suma lo que el visitante eligió sin cuenta. */
  async fusionarCarrito(usuarioId: string, items: { productoId: string; cantidad: number }[]) {
    for (const i of items) {
      await this.ds.query(`INSERT INTO carrito_item (usuario_id, producto_id, cantidad) SELECT $1, id, $3 FROM producto WHERE id = $2 AND estado = 'PUBLICADO'
        ON CONFLICT (usuario_id, producto_id) DO UPDATE SET cantidad = GREATEST(carrito_item.cantidad, EXCLUDED.cantidad)`, [usuarioId, i.productoId, i.cantidad]);
    }
    return this.carrito(usuarioId);
  }

  // ---------- Compra (CU-04) ----------
  zonas() { return this.ds.query('SELECT departamento, con_cobertura "conCobertura", costo::float8 costo, dias_transito "diasTransito" FROM zona_envio ORDER BY departamento'); }
  direcciones(usuarioId: string) { return this.ds.manager.find(Direccion, { where: { usuarioId } }); }
  guardarDireccion(usuarioId: string, d: Partial<Direccion>) { return this.ds.manager.save(this.ds.manager.create(Direccion, { ...d, usuarioId })); }

  async cotizar(usuarioId: string, d: DatosEntrega, em: EntityManager = this.ds.manager) {
    const { items, subtotal } = await this.carrito(usuarioId, em);
    if (!items.length) throw conflicto('CARRITO_VACIO', 'Tu carrito está vacío.');
    const fisicos = items.filter((i: { tipo: string }) => i.tipo === 'FISICO');
    const faltantes = items.filter((i: { disponible: boolean }) => !i.disponible)
      .map((i: { productoId: string; nombre: string; stock: number; publicado: boolean }) => ({ productoId: i.productoId, nombre: i.nombre, disponible: i.publicado ? i.stock : 0 }));
    const modalidad: Modalidad = fisicos.length ? d.modalidad : 'DIGITAL';
    const recojoDisponible = fisicos.every((i: { permiteRecojo: boolean }) => i.permiteRecojo);
    let cobertura = true, costoEnvio = 0, diasTransito: number | null = null;
    if (modalidad === 'ENVIO' && d.departamento) {
      const zona = (await this.zonas()).find((z: { departamento: string }) => z.departamento === d.departamento);
      cobertura = !!zona?.conCobertura;
      if (cobertura) {
        costoEnvio = sumar([...new Set(fisicos.map((i: { artesanoId: string }) => i.artesanoId))].map(() => zona.costo));
        diasTransito = zona.diasTransito;
      }
    }
    return { items, modalidad, subtotal, costoEnvio, total: sumar([subtotal, costoEnvio]), cobertura, recojoDisponible, diasTransito, faltantes };
  }

  async crear(actor: Actor, d: { modalidad: 'ENVIO' | 'RECOJO'; direccionId?: string }) {
    exigirComprador(actor.rol);
    const id = await this.ds.transaction(async (em) => {
      const direccion = d.direccionId ? await em.findOneBy(Direccion, { id: d.direccionId, usuarioId: actor.id }) : null;
      const c = await this.cotizar(actor.id, { modalidad: d.modalidad, departamento: direccion?.departamento }, em);
      if (c.faltantes.length) throw conflicto('STOCK_INSUFICIENTE', 'Algunas piezas ya no están disponibles en esa cantidad. Ajusta tu carrito.', c.faltantes);
      if (c.modalidad === 'ENVIO') {
        if (!direccion) throw new ErrorDominio('VALIDACION', 'FALTA_DIRECCION', 'Indica la dirección de entrega.', { campos: { direccionId: 'Elige una dirección.' } });
        if (!c.cobertura) throw regla('CU-04', 'SIN_COBERTURA', `El operador no llega a ${direccion.departamento}. Puedes coordinar el recojo en la comunidad.`);
      }
      if (c.modalidad === 'RECOJO' && !c.recojoDisponible) throw regla('CU-04', 'SIN_RECOJO', 'Alguna comunidad de tu pedido no ofrece recojo.');
      const p = em.create(Pedido, {
        codigo: nuevoCodigo('AM'), compradorId: actor.id, estado: 'PENDIENTE_PAGO', modalidad: c.modalidad, costoEnvio: c.costoEnvio,
        direccionEntrega: c.modalidad === 'ENVIO' ? (({ id: _i, usuarioId: _u, ...resto }) => resto)(direccion!) as unknown as Record<string, string> : null,
      });
      const detalles = c.items.map((i: Record<string, never>) => em.create(DetallePedido, {
        productoId: i.productoId, artesanoId: i.artesanoId, nombreProducto: i.nombre, precioUnitario: i.precio, cantidad: i.cantidad, requiereEnvio: i.tipo === 'FISICO',
      }));
      p.detalles = detalles;
      p.calcularTotal();
      delete p.detalles;
      await em.save(p);
      for (const x of detalles) x.pedidoId = p.id;
      await em.insert(DetallePedido, detalles);
      return p.id;
    });
    return this.detalle(actor, id);
  }

  /**
   * Efectos del pago autorizado, dentro de la transacción del pago (RN-08).
   * Devuelve false si las piezas se agotaron mientras se pagaba: el pedido queda cancelado y debe reembolsarse.
   */
  async confirmarPago(em: EntityManager, pago: Pago): Promise<boolean> {
    const p = await bloquear(em, Pedido, pago.pedidoId!, 'el pedido');
    const detalles = await em.findBy(DetallePedido, { pedidoId: p.id });
    const productos = await bloquearVarios(em, Producto, detalles.map((d) => d.productoId));
    p.confirmarPago(pago);
    p.detalles = detalles;

    if (detalles.some((d) => !productos.get(d.productoId)!.hayStock(d.cantidad))) {
      p.cancelar('Las piezas se agotaron mientras se procesaba el pago. Se devuelve el importe completo.');
      await this.guardar(em, p);
      await this.bitacora.registrar(em, null, 'CANCELAR_SIN_STOCK', 'pedido', p.id, { estado: 'PENDIENTE_PAGO' }, { estado: p.estado });
      await this.avisos.encolar(em, p.compradorId, 'PEDIDO', `Pedido ${p.codigo} cancelado`, `${p.motivoCancelacion} Importe: S/ ${p.total.toFixed(2)}.`);
      return false;
    }
    for (const d of detalles) {
      const producto = productos.get(d.productoId)!;
      producto.descontarStock(d.cantidad);
      await em.save(producto);
    }
    const dias = await this.cfg.valor<number>('dias_habiles_preparacion', em);
    const fechaLimite = sumarDiasHabiles(new Date(), dias, await this.cfg.feriados(em));
    const envios: Envio[] = [];
    for (const artesanoId of [...new Set(detalles.map((d) => d.artesanoId))]) {
      const suyos = detalles.filter((d) => d.artesanoId === artesanoId);
      const conEnvio = suyos.some((d) => d.requiereEnvio);
      const comision = em.create(Comision, { pedidoId: p.id, artesanoId, base: p.baseDe(artesanoId), tasa: await this.cfg.tasa(em, artesanoId), estado: 'PENDIENTE' });
      if (!conEnvio) comision.habilitar(); // lo digital se entrega al confirmarse el pago
      await em.save(comision);
      if (conEnvio) {
        const e = await em.save(em.create(Envio, { pedidoId: p.id, artesanoId, modalidad: p.modalidad as 'ENVIO' | 'RECOJO', estado: 'PENDIENTE_PREPARACION', fechaLimite, enRiesgo: false }));
        await em.insert(EventoEnvio, { envioId: e.id, estado: e.estado, descripcion: 'Pago confirmado. El artesano prepara tu pieza.' });
        envios.push(e);
      }
      const { usuarioId } = await em.findOneByOrFail(Artesano, { id: artesanoId });
      await this.avisos.encolar(em, usuarioId, 'VENTA', `Nueva venta: pedido ${p.codigo}`,
        suyos.map((d) => `- ${d.cantidad} × ${d.nombreProducto}`).join('\n') + (conEnvio ? `\n\nTienes hasta el ${fechaLimite} para prepararlo (${dias} días hábiles).` : '\n\nEs un producto digital: ya fue entregado.'));
      await em.delete(CarritoItem, suyos.map((d) => ({ usuarioId: p.compradorId, productoId: d.productoId })));
    }
    p.actualizarSegunEnvios(envios);
    await this.guardar(em, p);
    await this.bitacora.registrar(em, null, 'CONFIRMAR_PAGO', 'pedido', p.id, { estado: 'PENDIENTE_PAGO' }, { estado: p.estado, pagoId: pago.id });
    return true;
  }
  private async guardar(em: EntityManager, p: Pedido) {
    delete p.detalles;
    delete p.envios;
    await em.save(p);
  }
  async sincronizarConEnvios(em: EntityManager, pedidoId: string) {
    const p = await bloquear(em, Pedido, pedidoId);
    const antes = p.estado;
    p.actualizarSegunEnvios(await em.findBy(Envio, { pedidoId }));
    if (p.estado === antes) return p;
    await this.guardar(em, p);
    await this.bitacora.registrar(em, null, 'CAMBIAR_ESTADO', 'pedido', p.id, { estado: antes }, { estado: p.estado });
    return p;
  }

  async listar(actor: Actor) {
    const lista = await this.ds.manager.find(Pedido, { where: actor.rol === 'COMPRADOR' ? { compradorId: actor.id } : {}, relations: { detalles: true, envios: true }, order: { creadoEn: 'DESC' }, take: 200 });
    return lista.map((p) => ({ ...p, envios: p.envios!.map(({ evidenciaUrl, ...e }) => ({ ...e, tieneEvidencia: !!evidenciaUrl })) }));
  }
  async detalle(actor: Actor, id: string) {
    const p = await this.ds.manager.findOne(Pedido, { where: { id }, relations: { detalles: true, envios: { eventos: true, artesano: { usuario: true, comunidad: true } } }, order: { envios: { eventos: { ocurridoEn: 'ASC' } } } });
    if (!p || (actor.rol === 'COMPRADOR' && p.compradorId !== actor.id)) throw noEncontrado('el pedido');
    const [extra] = await this.ds.query(`SELECT (SELECT json_build_object('id', r.id, 'valoracion', r.valoracion, 'comentario', r.comentario, 'estado', r.estado) FROM resena r WHERE r.pedido_id = $1) resena,
      (SELECT c.numero FROM comprobante c JOIN pago pg ON pg.id = c.pago_id WHERE pg.pedido_id = $1) comprobante,
      (SELECT json_build_object('monto', r.monto, 'estado', r.estado) FROM reembolso r JOIN pago pg ON pg.id = r.pago_id WHERE pg.pedido_id = $1) reembolso`, [id]);
    return {
      ...p, ...extra,
      envios: p.envios!.map(({ evidenciaUrl, artesano, ...e }) => ({ ...e, tieneEvidencia: !!evidenciaUrl, artesano: artesano!.usuario!.nombre, comunidad: artesano!.comunidad!.nombre })),
    };
  }
  /** Descarga de un producto digital ya pagado. */
  async archivoDigital(actor: Actor, pedidoId: string, productoId: string) {
    const p = await this.ds.manager.findOne(Pedido, { where: { id: pedidoId, compradorId: actor.id }, relations: { detalles: true } });
    if (!p?.pagadoEn || p.estado === 'CANCELADO' || !p.detalles!.some((d) => d.productoId === productoId && !d.requiereEnvio)) throw noEncontrado('la descarga');
    const producto = await this.ds.manager.findOneByOrFail(Producto, { id: productoId });
    if (!producto.archivoDigitalUrl) throw noEncontrado('el archivo');
    return { datos: await this.archivos.leer(producto.archivoDigitalUrl), clave: producto.archivoDigitalUrl, nombre: producto.nombre };
  }
  async datosComprobante(em: EntityManager, pedidoId: string) {
    const p = await em.findOneByOrFail(Pedido, { id: pedidoId });
    const lineas = (await em.findBy(DetallePedido, { pedidoId })).map((d) => ({ descripcion: d.nombreProducto, cantidad: d.cantidad, precioUnitario: d.precioUnitario, importe: d.importe(), digital: !d.requiereEnvio }));
    const comprador = await em.findOneByOrFail(Usuario, { id: p.compradorId });
    return { usuarioId: p.compradorId, cliente: comprador.nombre, codigo: p.codigo, lineas, costoEnvio: p.costoEnvio, total: p.total, enlace: `${config.urlFrontend}/mi-cuenta/pedidos/${p.id}`, notas: lineas.some((l) => l.digital) ? 'Descarga tus archivos digitales desde el detalle del pedido.' : '' };
  }
}
