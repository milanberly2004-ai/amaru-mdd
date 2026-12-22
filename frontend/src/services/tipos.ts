export type Rol = 'COMPRADOR' | 'ARTESANO' | 'COORDINADOR' | 'ADMINISTRADOR';
export type TipoPublicacion = 'productos' | 'experiencias';
export type EstadoPublicacion = 'BORRADOR' | 'PENDIENTE_APROBACION' | 'PUBLICADO' | 'PENDIENTE_CORRECCION' | 'DESPUBLICADO';
export type EstadoPedido = 'PENDIENTE_PAGO' | 'PAGADO' | 'EN_PREPARACION' | 'ENVIADO' | 'ENTREGADO' | 'CANCELADO';
export type EstadoEnvio = 'PENDIENTE_PREPARACION' | 'LISTO_DESPACHO' | 'ENVIADO' | 'ENTREGADO' | 'INCIDENCIA';
export type EstadoReserva = 'PENDIENTE_PAGO' | 'CONFIRMADA' | 'REALIZADA' | 'CANCELADA';
export type Modalidad = 'ENVIO' | 'RECOJO' | 'DIGITAL';

export interface Usuario { id: string; nombre: string; email: string; telefono: string | null; rol: Rol; comunidadId: string | null; artesanoId: string | null }
export interface Configuracion { tasaComision: number; tipoCambioUsd: number; politicaCancelacion: Politica; diasPreparacion: number }
export interface Politica { horasTotal: number; horasParcial: number; porcentajeParcial: number }
export interface Foto { id: string; url: string; textoAlt: string | null }
export interface Comunidad { id: string; nombre: string; pueblo: string; region: string; historia: string | null; imagenUrl: string | null; permiteRecojo: boolean; artesanos: number; productos: number; experiencias: number }
export interface ComunidadDetalle extends Comunidad { listaArtesanos: { id: string; nombre: string; especialidad: string | null }[] }
export interface ArtesanoPublico { id: string; nombre: string; biografia: string | null; especialidad: string | null; comunidad: Comunidad }
export interface Tarjeta {
  id: string; nombre: string; precio: number; categoria: string; material: string; tecnica: string; tipo?: 'FISICO' | 'DIGITAL'; stock?: number; duracionMinutos?: number; aforo?: number;
  comunidad: { id: string; nombre: string; pueblo: string }; artesano: { id: string; nombre: string }; fotos: Foto[]; valoracion: { promedio: number | null; total: number };
}
export interface Paso { hora: string; actividad: string }
export interface Ficha extends Tarjeta {
  descripcion: string; historia: string | null; dimensiones?: string | null; pesoGramos?: number | null; itinerario?: Paso[]; requisitos?: string | null; incluye?: string | null; noIncluye?: string | null;
  puntoEncuentro?: string | null; artesanoBiografia: string | null; artesanoEspecialidad: string | null; permiteRecojo: boolean; resenas: { id: string; valoracion: number; comentario: string; creadoEn: string; autor: string }[];
}
export interface Resultado { items: Tarjeta[]; total: number; pagina: number; porPagina: number; opciones: { categorias: string[]; materiales: string[]; tecnicas: string[]; precioMaximo: number | null } }
export interface Cupo { id: string; fecha: string; horaInicio: string; cuposTotales: number; cuposLibres: number; habilitado: boolean; disponible: boolean }

export interface ItemCarrito { productoId: string; nombre: string; precio: number; tipo: 'FISICO' | 'DIGITAL'; stock: number; cantidad: number; artesano: string; foto: string | null; disponible: boolean; importe: number }
export interface Carrito { items: ItemCarrito[]; subtotal: number }
export interface Zona { departamento: string; conCobertura: boolean; costo: number; diasTransito: number }
export interface Direccion { id: string; destinatario: string; telefono: string; departamento: string; provincia: string; distrito: string; linea: string; referencia?: string | null }
export interface Cotizacion extends Carrito { modalidad: Modalidad; costoEnvio: number; total: number; cobertura: boolean; recojoDisponible: boolean; diasTransito: number | null; faltantes: unknown[] }
export interface EventoEnvio { id: string; estado: EstadoEnvio; descripcion: string; ocurridoEn: string }
export interface Envio {
  id: string; modalidad: Modalidad; estado: EstadoEnvio; fechaLimite: string; enRiesgo: boolean; operador: string | null; codigoSeguimiento: string | null; recibidoPor: string | null; detalleIncidencia: string | null;
  tieneEvidencia?: boolean; eventos?: EventoEnvio[]; artesano?: string; comunidad?: string; codigo?: string; direccionEntrega?: Omit<Direccion, 'id'> | null; lineas?: { nombre: string; cantidad: number }[]; avisoOperador?: string | null;
}
export interface Pedido {
  id: string; codigo: string; estado: EstadoPedido; modalidad: Modalidad; direccionEntrega: Omit<Direccion, 'id'> | null; subtotal: number; costoEnvio: number; total: number; creadoEn: string; motivoCancelacion: string | null;
  detalles: { id: string; productoId: string; nombreProducto: string; precioUnitario: number; cantidad: number; requiereEnvio: boolean }[]; envios: Envio[];
  resena?: ResenaPropia | null; comprobante?: string | null; reembolso?: { monto: number; estado: string } | null;
}
export interface ResenaPropia { id: string; valoracion: number; comentario: string; estado: string; creadoEn?: string }
export interface Reserva {
  id: string; codigo: string; estado: EstadoReserva; participantes: number; precioUnitario: number; total: number; politicaCancelacion: Politica; canceladaPor: string | null; montoReembolso: number | null; creadoEn: string;
  fecha: string; horaInicio: string; iniciada: boolean; comprador: string; experiencia: { id: string; nombre: string; puntoEncuentro: string | null; requisitos: string | null; foto: string | null }; resena: ResenaPropia | null; comprobante: string | null;
}
export interface Pago { id: string; estado: 'INICIADO' | 'AUTORIZADO' | 'RECHAZADO' | 'PENDIENTE_CONCILIACION'; monto: number; motivoRechazo: string | null; pedidoId: string | null; reservaId: string | null; urlPago: string | null; codigo: string; estadoOperacion: string }
export interface Elegible { tipo: 'PEDIDO' | 'RESERVA'; id: string; codigo: string; productos: { productoId?: string; nombre: string }[] }

export interface Documento { id: string; tipo: string; creadoEn: string }
export interface MiPerfil { id: string; biografia: string | null; especialidad: string | null; cuentaLiquidacion: string | null; estado: 'PENDIENTE' | 'VERIFICADO' | 'OBSERVADO'; observacion: string | null; comunidad: Comunidad; documentos: Documento[]; consentimientoVigenteHasta: string | null }
export interface MiPublicacion extends Omit<Ficha, 'comunidad' | 'artesano' | 'valoracion' | 'resenas'> { estado: EstadoPublicacion; observacion: string | null; archivoDigitalUrl?: string | null; comunidadId: string | null }
export interface Comision { id: string; artesano: string; operacion: string; origen: string; estadoOperacion: string; base: number; tasa: number; monto: number; netoArtesano: number; estado: 'PENDIENTE' | 'LIQUIDADA' | 'ANULADA'; elegibleDesde: string | null; creadoEn: string }
export interface Comisiones { items: Comision[]; resumen: { porCumplir: number; disponible: number; liquidado: number } }
export interface Liquidacion { id: string; artesano: string; periodoDesde: string; periodoHasta: string; montoBruto: number; montoComision: number; montoArtesano: number; estado: string; referenciaPago: string | null; operaciones: number }
export interface VistaLiquidacion { incluidas: Comision[]; excluidas: Comision[]; montoBruto: number; montoComision: number; montoArtesano: number }
export interface Beneficiario { id: string; nombre: string; operaciones: number; disponible: number; cuentaLiquidacion: string | null }
export interface Consentimiento { id: string; estado: 'PENDIENTE' | 'VIGENTE' | 'RETIRADO'; vigenteDesde: string; vigenteHasta: string; vigente: boolean; motivoRetiro: string | null }
export interface SolicitudArtesano { id: string; nombre: string; email: string; telefono: string | null; comunidad: Comunidad; especialidad: string | null; documentos: Documento[]; consentimientoVigente: boolean; observacion: string | null }
export interface SolicitudPublicacion extends Omit<MiPublicacion, 'comunidad'> { tipoPublicacion: TipoPublicacion; artesano: { id: string; nombre: string }; comunidad: Comunidad; cumple: Record<string, boolean> }
export interface Bandeja { artesanos: SolicitudArtesano[]; publicaciones: SolicitudPublicacion[] }
export interface Registro { id: string; accion: string; entidad: string; entidadId: string | null; datosAntes: unknown; datosDespues: unknown; creadoEn: string; usuario: string | null }
export interface PaginaBitacora { items: Registro[]; total: number; porPagina: number; opciones: { entidades: string[]; acciones: string[] } }
export interface ResenaModerable { id: string; valoracion: number; comentario: string; estado: string; creadoEn: string; autor: string; sobre: string }
export interface EnvioRiesgo { id: string; fechaLimite: string; codigo: string; artesano: string }
