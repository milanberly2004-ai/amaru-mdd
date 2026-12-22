import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Req, Res, UploadedFile, UseInterceptors, RawBodyRequest } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiHeader, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { FileStorage } from '../domain/puertos';
import { MAX_ARCHIVO } from '../infrastructure/archivos';
import { EnviosService } from '../modules/envios.service';
import { PagosService } from '../modules/pagos.service';
import { PedidosService } from '../modules/pedidos.service';
import { ResenasService } from '../modules/resenas.service';
import { ReservasService } from '../modules/reservas.service';
import { Actor as TActor } from '../modules/soporte.service';
import { CancelarReservaDto, CantidadDto, CotizarDto, DireccionDto, EditarResenaDto, EntregaDto, FusionCarritoDto, PagoDto, PedidoDto, ResenaDto, ReservaDto } from './datos.dto';
import { Actor, Publico, Roles, enviarArchivo } from './http';

const Clave = () => ApiHeader({ name: 'Idempotency-Key', required: true, description: 'Identificador único del intento de pago' });

@ApiTags('carrito') @ApiBearerAuth() @Roles('COMPRADOR') @Controller('carrito')
export class CarritoController {
  constructor(private readonly s: PedidosService) {}
  @Get() ver(@Actor() a: TActor) { return this.s.carrito(a.id); }
  @HttpCode(200) @Post('fusionar') fusionar(@Actor() a: TActor, @Body() d: FusionCarritoDto) { return this.s.fusionarCarrito(a.id, d.items); }
  /** Con cantidad 0 se retira la pieza. */
  @Put(':productoId') poner(@Actor() a: TActor, @Param('productoId', ParseUUIDPipe) id: string, @Body() d: CantidadDto) { return this.s.ponerEnCarrito(a.id, id, d.cantidad); }
}

@ApiTags('pedidos') @ApiBearerAuth() @Roles('COMPRADOR') @Controller('pedidos')
export class PedidosController {
  constructor(private readonly s: PedidosService, private readonly pagos: PagosService) {}
  @Publico() @Get('zonas') zonas() { return this.s.zonas(); }
  @Get('direcciones') direcciones(@Actor() a: TActor) { return this.s.direcciones(a.id); }
  @Post('direcciones') direccion(@Actor() a: TActor, @Body() d: DireccionDto) { return this.s.guardarDireccion(a.id, d); }
  @HttpCode(200) @Post('cotizar') cotizar(@Actor() a: TActor, @Body() d: CotizarDto) { return this.s.cotizar(a.id, d); }
  @Post() crear(@Actor() a: TActor, @Body() d: PedidoDto) { return this.s.crear(a, d); }
  @Roles('COMPRADOR', 'ADMINISTRADOR') @Get() listar(@Actor() a: TActor) { return this.s.listar(a); }
  @Roles('COMPRADOR', 'ADMINISTRADOR') @Get(':id') detalle(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.detalle(a, id); }
  @Clave() @HttpCode(200) @Post(':id/pagar') pagar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) pedidoId: string, @Headers('idempotency-key') k?: string) { return this.pagos.iniciar(a, { pedidoId }, k); }
  @Get(':id/descargas/:productoId')
  async descargar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Param('productoId', ParseUUIDPipe) p: string, @Res() res: Response) {
    const f = await this.s.archivoDigital(a, id, p);
    enviarArchivo(res, f.datos, f.clave, f.nombre);
  }
}

@ApiTags('pagos') @ApiBearerAuth() @Controller('pagos')
export class PagosController {
  constructor(private readonly s: PagosService) {}
  @Clave() @Roles('COMPRADOR') @HttpCode(200) @Post()
  iniciar(@Actor() a: TActor, @Body() d: PagoDto, @Headers('idempotency-key') k?: string) { return this.s.iniciar(a, d.pedidoId ? { pedidoId: d.pedidoId } : { reservaId: d.reservaId! }, k); }
  /** Notificación de la pasarela, firmada con HMAC-SHA256 en la cabecera x-firma. Repetirla no tiene efecto. */
  @Publico() @HttpCode(200) @Post('callback')
  callback(@Req() req: RawBodyRequest<Request>, @Headers('x-firma') firma?: string) { return this.s.manejarCallback(req.rawBody ?? Buffer.alloc(0), firma); }
  @Roles('COMPRADOR', 'ADMINISTRADOR') @Get(':id') consultar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.consultar(a, id); }
  /** Reintenta un reembolso que quedó pendiente o falló. */
  @Roles('ADMINISTRADOR') @HttpCode(200) @Post(':id/reembolso') reembolso(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.reintentarReembolso(a, id); }
}

@ApiTags('envios') @ApiBearerAuth() @Roles('ARTESANO') @Controller('envios')
export class EnviosController {
  constructor(private readonly s: EnviosService, private readonly archivos: FileStorage) {}
  @Get() mios(@Actor() a: TActor) { return this.s.delArtesano(a); }
  @Roles('ADMINISTRADOR') @Get('en-riesgo') riesgo() { return this.s.enRiesgo(); }
  /** Notificación firmada del operador logístico. */
  @Publico() @HttpCode(200) @Post('callback')
  callback(@Req() req: RawBodyRequest<Request>, @Headers('x-firma') firma?: string) { return this.s.manejarCallback(req.rawBody ?? Buffer.alloc(0), firma); }
  @HttpCode(200) @Post(':id/preparar') preparar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.preparar(a, id); }
  @HttpCode(200) @Post(':id/enviar') enviar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.enviar(a, id); }
  @Roles('ARTESANO', 'ADMINISTRADOR') @HttpCode(200) @ApiConsumes('multipart/form-data') @UseInterceptors(FileInterceptor('evidencia', { limits: { fileSize: MAX_ARCHIVO } })) @Post(':id/entregar')
  entregar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Body() d: EntregaDto, @UploadedFile() f?: Express.Multer.File) { return this.s.entregar(a, id, d, f); }
  @Roles('ARTESANO', 'COMPRADOR', 'ADMINISTRADOR') @Get(':id/tracking') tracking(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.tracking(a, id); }
  @Roles('ARTESANO', 'COMPRADOR', 'ADMINISTRADOR') @Get(':id/evidencia')
  async evidencia(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) { const c = await this.s.evidencia(a, id); enviarArchivo(res, await this.archivos.leer(c), c); }
}

@ApiTags('reservas') @ApiBearerAuth() @Roles('COMPRADOR') @Controller('reservas')
export class ReservasController {
  constructor(private readonly s: ReservasService, private readonly pagos: PagosService) {}
  @Post() crear(@Actor() a: TActor, @Body() d: ReservaDto) { return this.s.crear(a, d); }
  @Roles('COMPRADOR', 'COORDINADOR', 'ARTESANO', 'ADMINISTRADOR') @Get() listar(@Actor() a: TActor) { return this.s.listar(a); }
  @Roles('COMPRADOR', 'COORDINADOR', 'ADMINISTRADOR') @Get(':id') detalle(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.detalle(a, id); }
  @Clave() @HttpCode(200) @Post(':id/pagar') pagar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) reservaId: string, @Headers('idempotency-key') k?: string) { return this.pagos.iniciar(a, { reservaId }, k); }
  /** Reembolso que correspondería si se cancela ahora (RN-07). */
  @Roles('COMPRADOR', 'COORDINADOR') @Get(':id/cancelacion') vista(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.vistaCancelacion(a, id); }
  @Roles('COMPRADOR', 'COORDINADOR') @HttpCode(200) @Post(':id/cancelar')
  async cancelar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Body() d: CancelarReservaDto) { await this.s.cancelar(a, id, d); this.pagos.despues(); return this.s.detalle(a, id); }
  @Roles('COORDINADOR') @HttpCode(200) @Post(':id/realizar') realizar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.marcarRealizada(a, id); }
}

@ApiTags('resenas') @ApiBearerAuth() @Roles('COMPRADOR') @Controller('resenas')
export class ResenasController {
  constructor(private readonly s: ResenasService) {}
  @Get('elegibles') elegibles(@Actor() a: TActor) { return this.s.elegibles(a); }
  @Get('mias') mias(@Actor() a: TActor) { return this.s.mias(a); }
  @Post() crear(@Actor() a: TActor, @Body() d: ResenaDto) { return this.s.crear(a, d); }
  @Patch(':id') editar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Body() d: EditarResenaDto) { return this.s.editar(a, id, d); }
}
