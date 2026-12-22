import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UploadedFile, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { MAX_ARCHIVO } from '../infrastructure/archivos';
import { CatalogoService } from '../modules/catalogo.service';
import { Actor as TActor } from '../modules/soporte.service';
import { CuposDto, EditarExperienciaDto, EditarProductoDto, ExperienciaDto, FiltrosDto, ProductoDto, TextoAltDto } from './datos.dto';
import { Actor, Publico, Roles } from './http';

const fotos = () => FilesInterceptor('fotos', 10, { limits: { fileSize: MAX_ARCHIVO } });

@ApiTags('productos') @ApiBearerAuth() @Roles('ARTESANO') @Controller('productos')
export class ProductosController {
  constructor(private readonly s: CatalogoService) {}
  @Publico() @Get() buscar(@Query() f: FiltrosDto) { return this.s.buscar('productos', f); }
  @Get('mias') mias(@Actor() a: TActor) { return this.s.mias(a, 'productos'); }
  @Get('mias/:id') mia(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.miFicha(a, 'productos', id); }
  @Publico() @Get(':id') ficha(@Param('id', ParseUUIDPipe) id: string) { return this.s.ficha('productos', id); }
  @Post() crear(@Actor() a: TActor, @Body() d: ProductoDto) { return this.s.crear(a, 'productos', d as never); }
  @Patch(':id') editar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Body() d: EditarProductoDto) { return this.s.editar(a, 'productos', id, d as never); }
  @HttpCode(204) @Delete(':id') eliminar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.eliminar(a, 'productos', id); }
  @HttpCode(200) @Post(':id/publicar') publicar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.publicar(a, 'productos', id); }
  @HttpCode(200) @Post(':id/retirar') retirar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.retirar(a, 'productos', id); }
  @ApiConsumes('multipart/form-data') @UseInterceptors(fotos()) @Post(':id/fotos')
  subir(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @UploadedFiles() f: Express.Multer.File[], @Body() d: TextoAltDto) { return this.s.subirFotos(a, 'productos', id, f, d.textoAlt); }
  @Delete(':id/fotos/:fotoId') quitar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Param('fotoId', ParseUUIDPipe) fotoId: string) { return this.s.quitarFoto(a, 'productos', id, fotoId); }
  @ApiConsumes('multipart/form-data') @UseInterceptors(FileInterceptor('archivo', { limits: { fileSize: MAX_ARCHIVO } })) @Post(':id/archivo-digital')
  digital(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() f?: Express.Multer.File) { return this.s.subirArchivoDigital(a, id, f); }
}

@ApiTags('experiencias') @ApiBearerAuth() @Roles('ARTESANO') @Controller('experiencias')
export class ExperienciasController {
  constructor(private readonly s: CatalogoService) {}
  @Publico() @Get() buscar(@Query() f: FiltrosDto) { return this.s.buscar('experiencias', f); }
  @Get('mias') mias(@Actor() a: TActor) { return this.s.mias(a, 'experiencias'); }
  @Get('mias/:id') mia(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.miFicha(a, 'experiencias', id); }
  @Roles('COORDINADOR') @Get('mi-comunidad') comunidad(@Actor() a: TActor) { return this.s.deMiComunidad(a); }
  @Publico() @Get(':id') ficha(@Param('id', ParseUUIDPipe) id: string) { return this.s.ficha('experiencias', id); }
  /** CU-10: consulta sin bloquear cupos. */
  @Publico() @Get(':id/calendario') calendario(@Param('id', ParseUUIDPipe) id: string, @Actor() a?: TActor) { return this.s.calendario(id, a); }
  @Roles('COORDINADOR') @Put(':id/cupos') cupos(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Body() d: CuposDto) { return this.s.declararCupos(a, id, d); }
  @Post() crear(@Actor() a: TActor, @Body() d: ExperienciaDto) { return this.s.crear(a, 'experiencias', d as never); }
  @Patch(':id') editar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Body() d: EditarExperienciaDto) { return this.s.editar(a, 'experiencias', id, d as never); }
  @HttpCode(204) @Delete(':id') eliminar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.eliminar(a, 'experiencias', id); }
  @HttpCode(200) @Post(':id/publicar') publicar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.publicar(a, 'experiencias', id); }
  @HttpCode(200) @Post(':id/retirar') retirar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string) { return this.s.retirar(a, 'experiencias', id); }
  @ApiConsumes('multipart/form-data') @UseInterceptors(fotos()) @Post(':id/fotos')
  subir(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @UploadedFiles() f: Express.Multer.File[], @Body() d: TextoAltDto) { return this.s.subirFotos(a, 'experiencias', id, f, d.textoAlt); }
  @Delete(':id/fotos/:fotoId') quitar(@Actor() a: TActor, @Param('id', ParseUUIDPipe) id: string, @Param('fotoId', ParseUUIDPipe) fotoId: string) { return this.s.quitarFoto(a, 'experiencias', id, fotoId); }
}
