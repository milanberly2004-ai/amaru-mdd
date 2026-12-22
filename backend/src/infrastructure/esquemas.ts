import { DefaultNamingStrategy, EntitySchema, EntitySchemaColumnOptions, EntitySchemaRelationOptions } from 'typeorm';
import { CupoFecha, Experiencia, Foto, Producto } from '../domain/catalogo';
import { Comision, Liquidacion } from '../domain/comision';
import { Artesano, Comunidad, Consentimiento, DocumentoArtesano, Usuario } from '../domain/comunidad';
import { Comprobante, EventoPasarela, Pago, Reembolso } from '../domain/pago';
import { DetallePedido, Envio, EventoEnvio, Pedido } from '../domain/pedido';
import { Resena } from '../domain/resena';
import { Reserva } from '../domain/reserva';
import { BitacoraAuditoria, CarritoItem, Direccion, Notificacion } from '../domain/sistema';

/** Las clases del dominio se mapean desde fuera: no conocen TypeORM. */
export class NombresSnake extends DefaultNamingStrategy {
  columnName(propiedad: string, nombre: string) {
    return nombre || propiedad.replace(/[A-Z]/g, (l) => `_${l.toLowerCase()}`);
  }
}
type Col = EntitySchemaColumnOptions;
const col = (type: Col['type'], extra: Partial<Col> = {}): Col => ({ type, nullable: true, ...extra });
const num = { to: (v: unknown) => v, from: (v: string | null) => (v === null ? null : Number(v)) };
const id: Col = { type: 'uuid', primary: true, generated: 'uuid' };
const uuid = col('uuid'), txt = col('text'), int = col('int'), bool = col('boolean'), ts = col('timestamptz');
const fecha = col('date'), json = col('jsonb'), dinero = col('numeric', { transformer: num });
const creado: Col = { type: 'timestamptz', createDate: true };
const calculada: Col = { ...dinero, insert: false, update: false };
const uno = (target: Function, name: string): EntitySchemaRelationOptions => ({ type: 'many-to-one', target: () => target, joinColumn: { name } });
const varios = (target: Function, inverseSide: string): EntitySchemaRelationOptions => ({ type: 'one-to-many', target: () => target, inverseSide });

function mapa<T extends object>(target: new () => T, tableName: string, columns: Record<string, Col>, relations: Record<string, EntitySchemaRelationOptions> = {}) {
  return new EntitySchema<any>({ name: target.name, target, tableName, columns, relations });
}
const publicacion = {
  id, artesanoId: uuid, comunidadId: uuid, nombre: txt, descripcion: txt, historia: txt, categoria: txt, material: txt, tecnica: txt,
  precio: dinero, estado: txt, observacion: txt, publicadoEn: ts, creadoEn: creado,
};
const relPublicacion = { artesano: uno(Artesano, 'artesano_id'), comunidad: uno(Comunidad, 'comunidad_id') };

export const esquemas = [
  mapa(Comunidad, 'comunidad', { id, nombre: txt, pueblo: txt, region: txt, historia: txt, imagenUrl: txt, permiteRecojo: bool }),
  mapa(Usuario, 'usuario', { id, nombre: txt, email: txt, passwordHash: { ...txt, select: false }, telefono: txt, rol: txt, comunidadId: uuid, activo: bool, creadoEn: creado }),
  mapa(Consentimiento, 'consentimiento', { id, comunidadId: uuid, documentoUrl: txt, estado: txt, vigenteDesde: fecha, vigenteHasta: fecha, validadoPor: uuid, validadoEn: ts, retiradoEn: ts, motivoRetiro: txt, creadoEn: creado }),
  mapa(Artesano, 'artesano',
    { id, usuarioId: uuid, comunidadId: uuid, biografia: txt, especialidad: txt, fotoUrl: txt, cuentaLiquidacion: txt, estado: txt, observacion: txt, verificadoPor: uuid, verificadoEn: ts, comisionAplicada: dinero, creadoEn: creado },
    { usuario: uno(Usuario, 'usuario_id'), comunidad: uno(Comunidad, 'comunidad_id'), documentos: varios(DocumentoArtesano, 'artesano') }),
  mapa(DocumentoArtesano, 'documento_artesano', { id, artesanoId: uuid, tipo: txt, archivoUrl: txt, creadoEn: creado }, { artesano: uno(Artesano, 'artesano_id') }),
  mapa(Producto, 'producto', { ...publicacion, tipo: txt, dimensiones: txt, pesoGramos: int, stock: int, archivoDigitalUrl: txt }, { ...relPublicacion, fotos: varios(Foto, 'producto') }),
  mapa(Experiencia, 'experiencia', { ...publicacion, itinerario: json, requisitos: txt, incluye: txt, noIncluye: txt, puntoEncuentro: txt, duracionMinutos: int, aforo: int }, { ...relPublicacion, fotos: varios(Foto, 'experiencia') }),
  mapa(Foto, 'foto', { id, productoId: uuid, experienciaId: uuid, url: txt, textoAlt: txt, mime: txt, tamanoBytes: int, orden: int }, { producto: uno(Producto, 'producto_id'), experiencia: uno(Experiencia, 'experiencia_id') }),
  mapa(CupoFecha, 'cupo_fecha', { id, experienciaId: uuid, fecha, horaInicio: col('time'), cuposTotales: int, cuposLibres: int, habilitado: bool, declaradoPor: uuid }),
  mapa(CarritoItem, 'carrito_item', { usuarioId: { type: 'uuid', primary: true }, productoId: { type: 'uuid', primary: true }, cantidad: int }),
  mapa(Direccion, 'direccion', { id, usuarioId: uuid, destinatario: txt, telefono: txt, departamento: txt, provincia: txt, distrito: txt, linea: txt, referencia: txt }),
  mapa(Pedido, 'pedido', { id, codigo: txt, compradorId: uuid, estado: txt, modalidad: txt, direccionEntrega: json, subtotal: dinero, costoEnvio: dinero, total: dinero, pagadoEn: ts, entregadoEn: ts, canceladoEn: ts, motivoCancelacion: txt, creadoEn: creado },
    { detalles: varios(DetallePedido, 'pedido'), envios: varios(Envio, 'pedido') }),
  mapa(DetallePedido, 'detalle_pedido', { id, pedidoId: uuid, productoId: uuid, artesanoId: uuid, nombreProducto: txt, precioUnitario: dinero, cantidad: int, requiereEnvio: bool }, { pedido: uno(Pedido, 'pedido_id') }),
  mapa(Envio, 'envio', { id, pedidoId: uuid, artesanoId: uuid, modalidad: txt, estado: txt, fechaLimite: fecha, enRiesgo: bool, operador: txt, codigoSeguimiento: txt, evidenciaTipo: txt, evidenciaUrl: txt, recibidoPor: txt, detalleIncidencia: txt, listoEn: ts, enviadoEn: ts, entregadoEn: ts, creadoEn: creado },
    { pedido: uno(Pedido, 'pedido_id'), artesano: uno(Artesano, 'artesano_id'), eventos: varios(EventoEnvio, 'envio') }),
  mapa(EventoEnvio, 'evento_envio', { id, envioId: uuid, estado: txt, descripcion: txt, ocurridoEn: { type: 'timestamptz', createDate: true } }, { envio: uno(Envio, 'envio_id') }),
  mapa(Reserva, 'reserva', { id, codigo: txt, compradorId: uuid, experienciaId: uuid, cupoFechaId: uuid, participantes: int, precioUnitario: dinero, total: dinero, politicaCancelacion: json, estado: txt, confirmadaEn: ts, realizadaEn: ts, canceladaEn: ts, canceladaPor: txt, montoReembolso: dinero, creadoEn: creado },
    { experiencia: uno(Experiencia, 'experiencia_id'), cupo: uno(CupoFecha, 'cupo_fecha_id') }),
  mapa(Pago, 'pago', { id, pedidoId: uuid, reservaId: uuid, idempotencyKey: txt, transaccionId: txt, monto: dinero, moneda: txt, estado: txt, motivoRechazo: txt, evidencia: json, creadoEn: creado }),
  mapa(EventoPasarela, 'evento_pasarela', { eventoId: { type: 'text', primary: true }, pagoId: uuid, firmaValida: bool, contenido: json }),
  mapa(Reembolso, 'reembolso', { id, pagoId: uuid, idempotencyKey: txt, transaccionId: txt, monto: dinero, estado: txt, motivo: txt, creadoEn: creado }, { pago: uno(Pago, 'pago_id') }),
  mapa(Comprobante, 'comprobante', { id, numero: { ...txt, default: '' }, pagoId: uuid, datos: json, emitidoEn: { type: 'timestamptz', createDate: true } }),
  mapa(Liquidacion, 'liquidacion', { id, artesanoId: uuid, periodoDesde: fecha, periodoHasta: fecha, montoBruto: dinero, montoComision: dinero, montoArtesano: dinero, estado: txt, referenciaPago: txt, fechaPago: ts, ejecutadaPor: uuid, creadoEn: creado }),
  mapa(Comision, 'comision', { id, pedidoId: uuid, reservaId: uuid, artesanoId: uuid, base: dinero, tasa: dinero, monto: calculada, netoArtesano: calculada, estado: txt, elegibleDesde: ts, liquidacionId: uuid, creadoEn: creado }),
  mapa(Resena, 'resena', { id, autorId: uuid, pedidoId: uuid, productoId: uuid, reservaId: uuid, valoracion: int, comentario: txt, estado: txt, creadoEn: creado }),
  mapa(BitacoraAuditoria, 'bitacora_auditoria', { id: { type: 'bigint', primary: true, generated: 'increment' }, usuarioId: uuid, accion: txt, entidad: txt, entidadId: uuid, datosAntes: json, datosDespues: json, ip: col('inet'), createdAt: { type: 'timestamptz', createDate: true } }),
  mapa(Notificacion, 'notificacion', { id, usuarioId: uuid, tipo: txt, asunto: txt, cuerpo: txt, estado: txt, intentos: int, proximoIntento: ts, ultimoError: txt, creadoEn: creado, enviadoEn: ts }),
];
