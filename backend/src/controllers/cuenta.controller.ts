import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { FileStorage } from '../domain/puertos';
import { config } from '../infrastructure/config';
import { MAX_ARCHIVO } from '../infrastructure/archivos';
import { ArtesanosService } from '../modules/artesanos.service';
import { AuthService } from '../modules/auth.service';
import { Actor as TActor, Configuracion } from '../modules/soporte.service';
import { ConsentimientoDto, DocumentoDto, IngresoDto, MotivoDto, PerfilArtesanoDto, RegistroDto } from './datos.dto';
import { Actor, Publico, Roles, enviarArchivo } from './http';

const COOKIE = 'amaru_refresh';
const opciones: CookieOptions = { httpOnly: true, sameSite: 'strict', secure: config.cookieSegura, path: '/api/v1/auth' };
const limite = { limits: { fileSize: MAX_ARCHIVO, files: 1 } };

@ApiTags('auth') @Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  private responder(res: Response, s: { acceso: string; refresh: string; usuario: unknown }) {
    res.cookie(COOKIE, s.refresh, { ...opciones, maxAge: 7 * 86_400_000 });
    return { acceso: s.acceso, usuario: s.usuario };
  }
  @Publico() @Throttle({ default: { limit: 10, ttl: 60_000 } }) @Post('registro')
  async registro(@Body() d: RegistroDto, @Res({ passthrough: true }) res: Response) { return this.responder(res, await this.auth.registrar(d)); }
  @Publico() @Throttle({ default: { limit: 10, ttl: 60_000 } }) @HttpCode(200) @Post('login')
  async login(@Body() d: IngresoDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) { return this.responder(res, await this.auth.ingresar(d.email, d.clave, req.ip)); }
  @Publico() @HttpCode(200) @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) { return this.responder(res, await this.auth.renovar(req.cookies?.[COOKIE])); }
  @Publico() @HttpCode(204) @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) { await this.auth.salir(req.cookies?.[COOKIE]); res.clearCookie(COOKIE, opciones); }
  @ApiBearerAuth() @Get('perfil') perfil(@Actor() a: TActor) { return this.auth.perfil(a.id); }
}

@ApiTags('artesanos') @ApiBearerAuth() @Controller('artesanos')
export class ArtesanosController {
  constructor(private readonly s: ArtesanosService) {}
  @Roles('ARTESANO') @Get('mi-perfil') mio(@Actor() a: TActor) { return this.s.miPerfil(a); }
  @Roles('ARTESANO') @Patch('mi-perfil') editar(@Actor() a: TActor, @Body() d: PerfilArtesanoDto) { return this.s.actualizarPerfil(a, d); }
  /** Solicitud de verificación: la constancia comunal es obligatoria (RN-01). */
  @Roles('ARTESANO') @ApiConsumes('multipart/form-data') @UseInterceptors(FileInterceptor('archivo', limite)) @Post('mi-perfil/documentos')
  documento(@Actor() a: TActor, @Body() d: DocumentoDto, @UploadedFile() f?: Express.Multer.File) { return this.s.subirDocumento(a, d.tipo, f); }
  @Publico() @Get(':id') publico(@Param('id', ParseUUIDPipe) id: string) { return this.s.publico(id); }
}

@ApiTags('comunidades') @Controller('comunidades')
export class ComunidadesController {
  constructor(private readonly s: ArtesanosService) {}
  @Publico() @Get() listar() { return this.s.comunidades(); }
  @Publico() @Get(':id') una(@Param('id', ParseUUIDPipe) id: string) { return this.s.comunidad(id); }
}

@ApiTags('consentimientos') @ApiBearerAuth() @Roles('COORDINADOR') @Controller('consentimientos')
export class ConsentimientosController {
  constructor(private readonly s: ArtesanosService, private readonly archivos: FileStorage) {}
  @Roles('COORDINADOR', 'ADMINISTRADOR') @Get() listar(@Actor() a: TActor) { return this.s.consentimientos(a); }
  @ApiConsumes('multipart/form-data') @UseInterceptors(FileInterceptor('archivo', limite)) @Post()
  crear(@Actor() a: TActor, @Body() d: ConsentimientoDto, @UploadedFile() f?: Express.Multer.File) { return this.s.registrarConsentimiento(a, d, f); }
  @HttpCode(200) @Post(':id/validar') validar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.validarConsentimiento(a, id); }
  @HttpCode(200) @Post(':id/retirar') retirar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Body() d: MotivoDto) { return this.s.retirarConsentimiento(a, id, d.motivo); }
  @Roles('COORDINADOR', 'ADMINISTRADOR') @Get(':id/documento')
  async documento(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) { const c = await this.s.documentoConsentimiento(a, id); enviarArchivo(res, await this.archivos.leer(c), c); }
}

@ApiTags('sistema') @Controller()
export class SistemaController {
  constructor(private readonly cfg: Configuracion) {}
  @Publico() @Get('configuracion') configuracion() { return this.cfg.publica(); }
  @Publico() @Get('salud') async salud() { await this.cfg.valor('tasa_comision'); return { estado: 'ok' }; }
}
