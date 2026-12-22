import { Body, Controller, Get, HttpCode, Param, ParseEnumPipe, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { FileStorage } from '../domain/puertos';
import { AdminService } from '../modules/admin.service';
import { TipoPublicacion } from '../modules/catalogo.service';
import { ComisionesService } from '../modules/comisiones.service';
import { ResenasService } from '../modules/resenas.service';
import { Actor as TActor } from '../modules/soporte.service';
import { TareasService } from '../modules/tareas.service';
import { ComunidadDto, FiltroBitacoraDto, FiltroComisionesDto, LiquidarDto, ModerarDto, ObservacionDto, PagoLiquidacionDto, PeriodoDto, PrecioDto, UsuarioInternoDto } from './datos.dto';
import { Actor, Roles, enviarArchivo } from './http';

enum Tipo { productos = 'productos', experiencias = 'experiencias' }
const PTipo = new ParseEnumPipe(Tipo);

@ApiTags('admin') @ApiBearerAuth() @Roles('ADMINISTRADOR') @Controller('admin')
export class AdminController {
  constructor(private readonly s: AdminService, private readonly resenas: ResenasService, private readonly tareas: TareasService, private readonly archivos: FileStorage) {}
  @Get('bandeja') bandeja() { return this.s.bandeja(); }
  @Get('documentos/:id') async documento(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) { const c = await this.s.documento(id); enviarArchivo(res, await this.archivos.leer(c), c); }
  @HttpCode(200) @Post('artesanos/:id/aprobar') aprobar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.resolverArtesano(a, id); }
  @HttpCode(200) @Post('artesanos/:id/observar') observar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Body() d: ObservacionDto) { return this.s.resolverArtesano(a, id, d.observacion); }
  @HttpCode(200) @Post('publicaciones/:tipo/:id/aprobar') aprobarP(@Actor() a: TActor, @Param('tipo', PTipo) t: TipoPublicacion, @Param('id', ParseUUIDPipe) id: string) { return this.s.resolverPublicacion(a, t, id); }
  @HttpCode(200) @Post('publicaciones/:tipo/:id/observar') observarP(@Actor() a: TActor, @Param('tipo', PTipo) t: TipoPublicacion, @Param('id', ParseUUIDPipe) id: string, @Body() d: ObservacionDto) { return this.s.resolverPublicacion(a, t, id, d.observacion); }
  @Get('bitacora') bitacora(@Query() f: FiltroBitacoraDto) { return this.s.consultarBitacora(f); }
  @Get('resenas') porModerar() { return this.resenas.porModerar(); }
  @HttpCode(200) @Post('resenas/:id/moderar') moderar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Body() d: ModerarDto) { return this.resenas.moderar(a, id, d.estado); }
  @Post('comunidades') comunidad(@Actor() a: TActor, @Body() d: ComunidadDto) { return this.s.crearComunidad(a, d); }
  @Post('usuarios') usuario(@Actor() a: TActor, @Body() d: UsuarioInternoDto) { return this.s.crearUsuario(a, d); }
  /** Ejecuta ya las tareas periódicas: conciliación, plazos, consentimientos y correo. */
  @HttpCode(200) @Post('tareas') ejecutar() { return this.tareas.ejecutarTodo(); }
}

@ApiTags('comisiones') @ApiBearerAuth() @Roles('ARTESANO', 'ADMINISTRADOR') @Controller('comisiones')
export class ComisionesController {
  constructor(private readonly s: ComisionesService) {}
  @Get() listar(@Actor() a: TActor, @Query() f: FiltroComisionesDto) { return this.s.listar(a, f); }
  @Roles('ARTESANO') @Get('simular') simular(@Actor() a: TActor, @Query() d: PrecioDto) { return this.s.simular(a, d.precio); }
}

@ApiTags('liquidaciones') @ApiBearerAuth() @Roles('ADMINISTRADOR') @Controller('liquidaciones')
export class LiquidacionesController {
  constructor(private readonly s: ComisionesService) {}
  @Roles('ARTESANO', 'ADMINISTRADOR') @Get() listar(@Actor() a: TActor) { return this.s.liquidaciones(a); }
  @Get('beneficiarios') beneficiarios() { return this.s.beneficiarios(); }
  @HttpCode(200) @Post('previsualizar') previsualizar(@Actor() a: TActor, @Body() d: PeriodoDto) { return this.s.previsualizar(a, d); }
  @Post() ejecutar(@Actor() a: TActor, @Body() d: LiquidarDto) { return this.s.ejecutar(a, d); }
  /** Con referencia queda pagada; sin ella, observada. */
  @HttpCode(200) @Post(':id/pago') pago(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Body() d: PagoLiquidacionDto) { return this.s.registrarPago(a, id, d); }
}
