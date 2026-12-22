export class BitacoraAuditoria {
  id: string; usuarioId?: string | null; accion: string; entidad: string; entidadId?: string | null;
  datosAntes?: unknown; datosDespues?: unknown; ip?: string | null; createdAt: Date;
}
export class Notificacion {
  id: string; usuarioId: string; tipo: string; asunto: string; cuerpo: string;
  estado: 'PENDIENTE' | 'ENVIADA' | 'FALLIDA'; intentos: number; proximoIntento: Date; ultimoError?: string | null;
  creadoEn: Date; enviadoEn?: Date | null;
}
export class CarritoItem { usuarioId: string; productoId: string; cantidad: number; }
export class Direccion {
  id: string; usuarioId: string; destinatario: string; telefono: string; departamento: string;
  provincia: string; distrito: string; linea: string; referencia?: string | null;
}
