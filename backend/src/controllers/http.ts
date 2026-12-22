import { ArgumentsHost, CanActivate, Catch, ExceptionFilter, ExecutionContext, HttpException, Injectable, Logger, SetMetadata, ValidationError, createParamDecorator } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request, Response } from 'express';
import { MulterError } from 'multer';
import { DataSource, QueryFailedError } from 'typeorm';
import { ErrorDominio, TipoError, prohibido } from '../domain/errores';
import { Rol } from '../domain/reglas';
import { mimeDe } from '../infrastructure/archivos';
import { Actor as TActor, Bitacora } from '../modules/soporte.service';

type Peticion = Request & { actor?: TActor };
export const Publico = () => SetMetadata('publico', true);
export const Roles = (...roles: Rol[]) => SetMetadata('roles', roles);
export const Actor = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<Peticion>().actor);

/** Autenticación JWT y control de acceso por rol. Todo es privado salvo lo marcado con @Publico(). */
@Injectable()
export class GuardaAcceso implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly jwt: JwtService, private readonly bitacora: Bitacora, private readonly ds: DataSource) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<Peticion>();
    const leer = <T>(clave: string) => this.reflector.getAllAndOverride<T>(clave, [ctx.getHandler(), ctx.getClass()]);
    const token = req.headers.authorization?.replace(/^Bearer /, '');
    if (token) {
      try {
        const { sub, rol, nombre, comunidadId, artesanoId } = await this.jwt.verifyAsync(token);
        req.actor = { id: sub, rol, nombre, comunidadId, artesanoId, ip: req.ip };
      } catch { /* token vencido o alterado: se trata como visitante */ }
    }
    if (leer<boolean>('publico')) return true;
    if (!req.actor) throw new ErrorDominio('NO_AUTENTICADO', 'SESION_REQUERIDA', 'Ingresa a tu cuenta para continuar.');
    const roles = leer<Rol[]>('roles');
    if (roles && !roles.includes(req.actor.rol)) {
      await this.bitacora.registrar(this.ds.manager, req.actor, 'ACCESO_DENEGADO', 'api', null, null, { metodo: req.method, ruta: req.path });
      throw prohibido();
    }
    return true;
  }
}

const ESTADO: Record<TipoError, number> = { VALIDACION: 400, NO_AUTENTICADO: 401, PROHIBIDO: 403, NO_ENCONTRADO: 404, CONFLICTO: 409, REGLA: 422, SERVICIO: 503 };
/** Formato único de error: { codigo, mensaje, regla?, campos?, datos? } */
@Catch()
export class FiltroErrores implements ExceptionFilter {
  private readonly log = new Logger('HTTP');
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (e instanceof ErrorDominio) return res.status(ESTADO[e.tipo]).json({ codigo: e.codigo, mensaje: e.message, ...e.extra });
    if (e instanceof HttpException) {
      const estado = e.getStatus();
      const textos: Record<number, [string, string]> = {
        404: ['NO_ENCONTRADO', 'No encontramos lo que buscas.'], 413: ['ARCHIVO_INVALIDO', 'Cada archivo puede pesar hasta 5 MB.'], 429: ['DEMASIADOS_INTENTOS', 'Demasiados intentos. Espera un minuto.'],
      };
      const [codigo, mensaje] = textos[estado] ?? ['SOLICITUD_INVALIDA', 'La solicitud no es válida.'];
      return res.status(estado).json({ codigo, mensaje });
    }
    if (e instanceof MulterError) return res.status(400).json({ codigo: 'ARCHIVO_INVALIDO', mensaje: 'No pudimos recibir los archivos.' });
    // La base de datos es la última barrera: una restricción violada es un conflicto, no una caída
    if (e instanceof QueryFailedError && ['23505', '23514', '23503', '40P01'].includes((e.driverError as { code: string }).code)) {
      this.log.warn(e.message);
      return res.status(409).json({ codigo: 'CONFLICTO_DE_DATOS', mensaje: 'Los datos cambiaron mientras procesábamos la solicitud. Inténtalo de nuevo.' });
    }
    this.log.error(e instanceof Error ? e.stack : e);
    return res.status(500).json({ codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado. Inténtalo de nuevo.' });
  }
}
export function erroresDeValidacion(errores: ValidationError[]) {
  const campos: Record<string, string> = {};
  const recorrer = (lista: ValidationError[], prefijo = '') => lista.forEach((x) => {
    if (x.constraints) {
      const textos = Object.values(x.constraints);
      campos[prefijo + x.property] = textos.find((t) => !/ must |should not exist/.test(t)) ?? 'Revisa este dato.';
    }
    if (x.children?.length) recorrer(x.children, `${prefijo}${x.property}.`);
  });
  recorrer(errores);
  return new ErrorDominio('VALIDACION', 'DATOS_INVALIDOS', 'Revisa los datos marcados.', { campos });
}
export function enviarArchivo(res: Response, datos: Buffer, clave: string, nombre?: string) {
  const extension = clave.split('.').pop();
  const limpio = nombre?.normalize('NFD').replace(/[^\w -]/g, '').trim() || 'archivo';
  res.set({ 'Content-Type': mimeDe(clave), 'Content-Disposition': `${nombre ? 'attachment' : 'inline'}; filename="${limpio}.${extension}"`, 'Cache-Control': 'private, no-store' }).send(datos);
}
