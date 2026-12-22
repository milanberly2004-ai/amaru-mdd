import { Injectable, Logger } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { mkdir, readFile, unlink, writeFile } from 'fs/promises';
import * as nodemailer from 'nodemailer';
import { basename, join, resolve } from 'path';
import { ErrorDominio, noEncontrado } from '../domain/errores';
import { Correo, EventoCobro, EventoLogistico, FileStorage, LogisticsOperator, MailService, PaymentGateway, ResultadoCobro } from '../domain/puertos';
import { config } from './config';

export const firmar = (cuerpo: Buffer | string, secreto: string) => createHmac('sha256', secreto).update(cuerpo).digest('hex');
export function firmaValida(cuerpo: Buffer, firma: string | undefined, secreto: string) {
  const a = Buffer.from(firmar(cuerpo, secreto)), b = Buffer.from(firma ?? '');
  return a.length === b.length && timingSafeEqual(a, b);
}

const sinServicio = (nombre: string) =>
  new ErrorDominio('SERVICIO', 'SERVICIO_NO_DISPONIBLE', `${nombre} no está disponible en este momento. Inténtalo más tarde.`);

/** Petición firmada, con límite de espera. */
async function llamar<T>(nombre: string, base: string, secreto: string, metodo: string, ruta: string, datos?: object): Promise<T> {
  const cuerpo = datos ? JSON.stringify(datos) : '';
  let r: Response;
  try {
    r = await fetch(base + ruta, {
      method: metodo, body: cuerpo || undefined, signal: AbortSignal.timeout(5000),
      headers: { 'content-type': 'application/json', 'x-firma': firmar(cuerpo || ruta, secreto) },
    });
  } catch (e) {
    new Logger(nombre).warn(`${metodo} ${ruta}: ${(e as Error).message}`);
    throw sinServicio(nombre);
  }
  const json = (await r.json().catch(() => ({}))) as T & { mensaje?: string };
  if (r.status >= 500) throw sinServicio(nombre);
  if (!r.ok) throw new ErrorDominio('CONFLICTO', 'RECHAZADO_POR_PROVEEDOR', json.mensaje ?? `${nombre} rechazó la solicitud.`);
  return json;
}

@Injectable()
export class PasarelaMock extends PaymentGateway {
  private pedir<T>(metodo: string, ruta: string, datos?: object) {
    return llamar<T>('La pasarela de pago', config.pasarela.url, config.pasarela.secreto, metodo, ruta, datos);
  }
  cobrar(p: { referencia: string; monto: number; descripcion: string; urlRetorno: string }) {
    return this.pedir<{ urlPago: string }>('POST', '/cobros', { ...p, moneda: 'PEN' });
  }
  consultar(referencia: string) { return this.pedir<ResultadoCobro>('GET', `/cobros/${referencia}`); }
  reembolsar(p: { transaccionId: string; monto: number; idempotencyKey: string }) {
    return this.pedir<{ transaccionId: string }>('POST', '/reembolsos', p);
  }
  manejarCallback(cuerpo: Buffer, firma?: string): EventoCobro | null {
    return firmaValida(cuerpo, firma, config.pasarela.secreto) ? JSON.parse(cuerpo.toString()) : null;
  }
}
/** PASARELA_MODO=real: punto de extensión. No envía cobros mientras no haya un proveedor integrado (CU-08 A2). */
@Injectable()
export class PasarelaReal extends PaymentGateway {
  async cobrar(): Promise<never> { throw sinServicio('La pasarela de pago'); }
  async consultar(): Promise<never> { throw sinServicio('La pasarela de pago'); }
  async reembolsar(): Promise<never> { throw sinServicio('La pasarela de pago'); }
  manejarCallback() { return null; }
}

@Injectable()
export class LogisticaMock extends LogisticsOperator {
  private pedir<T>(metodo: string, ruta: string, datos?: object) {
    return llamar<T>('El operador logístico', config.logistica.url, config.logistica.secreto, metodo, ruta, datos);
  }
  crearEnvio(p: { referencia: string; destino: Record<string, string>; descripcion: string }) {
    return this.pedir<{ operador: string; codigo: string }>('POST', '/envios', p);
  }
  obtenerTracking(codigo: string) { return this.pedir<EventoLogistico>('GET', `/envios/${encodeURIComponent(codigo)}`); }
  registrarEntrega(cuerpo: Buffer, firma?: string): EventoLogistico | null {
    return firmaValida(cuerpo, firma, config.logistica.secreto) ? JSON.parse(cuerpo.toString()) : null;
  }
}
/** LOGISTICA_MODO=real: punto de extensión. */
@Injectable()
export class LogisticaReal extends LogisticsOperator {
  async crearEnvio(): Promise<never> { throw sinServicio('El operador logístico'); }
  async obtenerTracking(): Promise<never> { throw sinServicio('El operador logístico'); }
  registrarEntrega() { return null; }
}

/** Claves con la forma "publico/archivo.ext" o "privado/archivo.ext". Solo lo público tiene URL. */
@Injectable()
export class AlmacenLocal extends FileStorage {
  private readonly raiz = resolve(config.archivos);
  private ruta(clave: string) {
    const ambito = clave.startsWith('publico/') ? 'publico' : 'privado';
    return join(this.raiz, ambito, basename(clave));
  }
  async subir(datos: Buffer, extension: string, ambito: 'publico' | 'privado') {
    const clave = `${ambito}/${randomUUID()}.${extension}`;
    await mkdir(join(this.raiz, ambito), { recursive: true });
    await writeFile(this.ruta(clave), datos);
    return clave;
  }
  obtenerUrl(clave: string) { return `/archivos/${basename(clave)}`; }
  async leer(clave: string) {
    try { return await readFile(this.ruta(clave)); } catch { throw noEncontrado('el archivo'); }
  }
  async borrar(clave: string) { await unlink(this.ruta(clave)).catch(() => undefined); }
}

@Injectable()
export class CorreoSmtp extends MailService {
  private readonly transporte = nodemailer.createTransport({
    host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465, requireTLS: !config.desarrollo,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000,
  });
  private async enviar(c: Correo) {
    await this.transporte.sendMail({ from: config.smtp.de, to: c.para, subject: c.asunto, text: c.texto });
  }
  enviarComprobante(c: Correo) { return this.enviar(c); }
  enviarNotificacion(c: Correo) { return this.enviar(c); }
}
