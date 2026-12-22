/** Interfaces que implementa la infraestructura. */
export interface ResultadoCobro {
  estado: 'AUTORIZADO' | 'RECHAZADO' | 'PENDIENTE';
  transaccionId?: string; monto?: number; motivo?: string;
}
export interface EventoCobro extends ResultadoCobro { eventoId: string; referencia: string }

export abstract class PaymentGateway {
  /** Abre un cobro. `referencia` es única: repetirla devuelve el mismo cobro. */
  abstract cobrar(p: { referencia: string; monto: number; descripcion: string; urlRetorno: string }): Promise<{ urlPago: string }>;
  abstract consultar(referencia: string): Promise<ResultadoCobro>;
  abstract reembolsar(p: { transaccionId: string; monto: number; idempotencyKey: string }): Promise<{ transaccionId: string }>;
  /** Verifica la firma y devuelve el evento, o null si no es auténtico. */
  abstract manejarCallback(cuerpo: Buffer, firma?: string): EventoCobro | null;
}

export interface EventoLogistico {
  codigo: string; estado: 'ENVIADO' | 'ENTREGADO' | 'INCIDENCIA'; detalle: string;
  evidencia?: { tipo: 'FOTO' | 'FIRMA'; mime: string; base64: string; recibidoPor?: string };
}
export abstract class LogisticsOperator {
  abstract crearEnvio(p: { referencia: string; destino: Record<string, string>; descripcion: string }): Promise<{ operador: string; codigo: string }>;
  abstract obtenerTracking(codigo: string): Promise<EventoLogistico>;
  /** Verifica la firma de un aviso del operador. */
  abstract registrarEntrega(cuerpo: Buffer, firma?: string): EventoLogistico | null;
}
export abstract class FileStorage {
  abstract subir(datos: Buffer, extension: string, ambito: 'publico' | 'privado'): Promise<string>;
  abstract obtenerUrl(clave: string): string;
  abstract leer(clave: string): Promise<Buffer>;
  abstract borrar(clave: string): Promise<void>;
}
export interface Correo { para: string; asunto: string; texto: string }
export abstract class MailService {
  abstract enviarComprobante(c: Correo): Promise<void>;
  abstract enviarNotificacion(c: Correo): Promise<void>;
}
