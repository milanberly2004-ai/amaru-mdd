import { OmitType, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';

const aBooleano = Transform(({ value }) => value === true || value === 'true');
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// ---------- Cuenta ----------
export class IngresoDto {
  @IsEmail({}, { message: 'Escribe un correo válido.' }) email: string;
  @IsString() @MaxLength(200) clave: string;
}
export class RegistroDto {
  @IsString() @Length(3, 150, { message: 'Escribe tu nombre completo.' }) nombre: string;
  @IsEmail({}, { message: 'Escribe un correo válido.' }) @MaxLength(254) email: string;
  @MinLength(8, { message: 'Usa al menos 8 caracteres.' }) @MaxLength(200) clave: string;
  @IsOptional() @IsString() @MaxLength(20) telefono?: string;
  @IsIn(['COMPRADOR', 'ARTESANO']) rol: 'COMPRADOR' | 'ARTESANO';
  /** Obligatoria para artesanos. */
  @ValidateIf((o) => o.rol === 'ARTESANO') @IsUUID(undefined, { message: 'Elige tu comunidad.' }) comunidadId?: string;
}
export class UsuarioInternoDto {
  @IsString() @Length(3, 150, { message: 'Escribe el nombre completo.' }) nombre: string;
  @IsEmail({}, { message: 'Escribe un correo válido.' }) email: string;
  @MinLength(8, { message: 'Usa al menos 8 caracteres.' }) @MaxLength(200) clave: string;
  @IsIn(['COORDINADOR', 'ADMINISTRADOR']) rol: 'COORDINADOR' | 'ADMINISTRADOR';
  @ValidateIf((o) => o.rol === 'COORDINADOR') @IsUUID(undefined, { message: 'Elige la comunidad.' }) comunidadId?: string;
}

// ---------- Artesanos y comunidades ----------
export class PerfilArtesanoDto {
  @IsOptional() @IsString() @MaxLength(2000) biografia?: string;
  @IsOptional() @IsString() @MaxLength(120) especialidad?: string;
  @IsOptional() @IsString() @MaxLength(60) cuentaLiquidacion?: string;
}
export class DocumentoDto { @IsIn(['CONSTANCIA_COMUNAL', 'IDENTIDAD', 'OTRO']) tipo: 'CONSTANCIA_COMUNAL' | 'IDENTIDAD' | 'OTRO'; }
export class ConsentimientoDto {
  @Matches(FECHA, { message: 'Indica la fecha de inicio.' }) vigenteDesde: string;
  @Matches(FECHA, { message: 'Indica la fecha de fin.' }) vigenteHasta: string;
}
export class MotivoDto { @IsString() @Length(5, 1000, { message: 'Explica el motivo (al menos 5 caracteres).' }) motivo: string; }
export class ObservacionDto { @IsString() @Length(5, 1000, { message: 'Detalla la observación (al menos 5 caracteres).' }) observacion: string; }
export class ComunidadDto {
  @IsString() @Length(2, 120, { message: 'Escribe el nombre.' }) nombre: string;
  @IsString() @Length(2, 80, { message: 'Indica el pueblo.' }) pueblo: string;
  @IsOptional() @IsString() @MaxLength(5000) historia?: string;
  @IsOptional() @IsBoolean() permiteRecojo?: boolean;
}

// ---------- Catálogo ----------
export class FiltrosDto {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsUUID() comunidad?: string;
  @IsOptional() @IsUUID() artesano?: string;
  /** Solo artesanías. */
  @IsOptional() @IsIn(['FISICO', 'DIGITAL']) tipo?: 'FISICO' | 'DIGITAL';
  @IsOptional() @IsString() @MaxLength(60) categoria?: string;
  @IsOptional() @IsString() @MaxLength(120) material?: string;
  @IsOptional() @IsString() @MaxLength(120) tecnica?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) precioMin?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) precioMax?: number;
  @IsOptional() @aBooleano disponibles?: boolean;
  @IsOptional() @IsIn(['recientes', 'precio_asc', 'precio_desc']) orden?: 'recientes' | 'precio_asc' | 'precio_desc';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) pagina?: number;
}
class PublicacionDto {
  @IsString() @Length(3, 150, { message: 'Escribe un nombre de 3 a 150 caracteres.' }) nombre: string;
  @IsOptional() @IsString() @MaxLength(5000) descripcion?: string;
  @IsOptional() @IsString() @MaxLength(5000) historia?: string;
  @IsString() @Length(2, 60, { message: 'Elige una categoría.' }) categoria: string;
  /** Comunidad de origen (RN-03). */
  @IsOptional() @IsUUID() comunidadId?: string;
  @IsOptional() @IsString() @MaxLength(120) material?: string;
  @IsOptional() @IsString() @MaxLength(120) tecnica?: string;
  /** En soles. Lo fija el artesano. */
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Escribe un precio con hasta 2 decimales.' }) @Min(1, { message: 'El precio mínimo es S/ 1.' }) @Max(100000) precio: number;
}
export class ProductoDto extends PublicacionDto {
  @IsIn(['FISICO', 'DIGITAL']) tipo: 'FISICO' | 'DIGITAL';
  @IsOptional() @IsString() @MaxLength(120) dimensiones?: string;
  @IsOptional() @IsInt() @Min(1) pesoGramos?: number;
  @IsOptional() @IsInt({ message: 'Escribe un número entero.' }) @Min(0) @Max(10000) stock?: number;
}
export class EditarProductoDto extends PartialType(OmitType(ProductoDto, ['tipo'])) {}
class PasoDto {
  @Matches(/^\d{2}:\d{2}$/, { message: 'Usa el formato HH:MM.' }) hora: string;
  @IsString() @Length(1, 300) actividad: string;
}
export class ExperienciaDto extends PublicacionDto {
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => PasoDto) itinerario?: PasoDto[];
  @IsOptional() @IsString() @MaxLength(2000) requisitos?: string;
  @IsOptional() @IsString() @MaxLength(2000) incluye?: string;
  @IsOptional() @IsString() @MaxLength(2000) noIncluye?: string;
  @IsOptional() @IsString() @MaxLength(200) puntoEncuentro?: string;
  @IsInt({ message: 'Indica la duración en minutos.' }) @Min(15) @Max(10080) duracionMinutos: number;
  @IsInt({ message: 'Indica el aforo.' }) @Min(1) @Max(200) aforo: number;
}
export class EditarExperienciaDto extends PartialType(ExperienciaDto) {}
export class TextoAltDto { @IsOptional() @IsString() @MaxLength(200) textoAlt?: string; }
export class CuposDto {
  @IsArray() @ArrayMinSize(1, { message: 'Elige al menos una fecha.' }) @ArrayMaxSize(92) @Matches(FECHA, { each: true }) @IsDateString({}, { each: true }) fechas: string[];
  @IsInt() @Min(1) @Max(200) cupos: number;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Usa el formato HH:MM.' }) horaInicio: string;
  @IsBoolean() habilitado: boolean;
}

// ---------- Compra ----------
export class ItemCarritoDto { @IsUUID() productoId: string; @IsInt() @Min(0) @Max(999) cantidad: number; }
export class CantidadDto { @IsInt() @Min(0) @Max(999) cantidad: number; }
export class FusionCarritoDto { @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => ItemCarritoDto) items: ItemCarritoDto[]; }
export class CotizarDto {
  @IsIn(['ENVIO', 'RECOJO']) modalidad: 'ENVIO' | 'RECOJO';
  @IsOptional() @IsString() @MaxLength(60) departamento?: string;
}
export class PedidoDto {
  @IsIn(['ENVIO', 'RECOJO']) modalidad: 'ENVIO' | 'RECOJO';
  @IsOptional() @IsUUID() direccionId?: string;
}
export class DireccionDto {
  @IsString() @Length(3, 150, { message: 'Escribe quién recibe.' }) destinatario: string;
  @Matches(/^\+?[\d\s-]{6,20}$/, { message: 'Escribe un teléfono válido.' }) telefono: string;
  @IsString() @Length(2, 60, { message: 'Elige el departamento.' }) departamento: string;
  @IsString() @Length(2, 80, { message: 'Escribe la provincia.' }) provincia: string;
  @IsString() @Length(2, 80, { message: 'Escribe el distrito.' }) distrito: string;
  @IsString() @Length(4, 200, { message: 'Escribe la dirección.' }) linea: string;
  @IsOptional() @IsString() @MaxLength(200) referencia?: string;
}
export class PagoDto {
  @ValidateIf((o) => !o.reservaId) @IsUUID() pedidoId?: string;
  @ValidateIf((o) => !o.pedidoId) @IsUUID() reservaId?: string;
}
export class EntregaDto {
  @IsIn(['FOTO', 'FIRMA']) tipo: 'FOTO' | 'FIRMA';
  @IsString() @Length(3, 150, { message: 'Escribe quién recibió.' }) recibidoPor: string;
}
export class ReservaDto { @IsUUID() experienciaId: string; @IsUUID() cupoFechaId: string; @IsInt() @Min(1) @Max(200) participantes: number; }
export class CancelarReservaDto {
  /** Confirmación explícita cuando no corresponde reembolso. */
  @IsOptional() @IsBoolean() aceptaSinReembolso?: boolean;
  @IsOptional() @IsString() @MaxLength(500) motivo?: string;
}
export class EditarResenaDto {
  @IsInt({ message: 'Elige entre 1 y 5.' }) valoracion: number;
  @IsString() @MaxLength(1000) comentario: string;
}
export class ResenaDto extends EditarResenaDto {
  @IsOptional() @IsUUID() pedidoId?: string;
  @IsOptional() @IsUUID() productoId?: string;
  @IsOptional() @IsUUID() reservaId?: string;
}

// ---------- Administración ----------
export class PeriodoDto {
  @IsUUID() artesanoId: string;
  @Matches(FECHA) @IsDateString() desde: string;
  @Matches(FECHA) @IsDateString() hasta: string;
}
export class LiquidarDto extends PeriodoDto {
  /** Importe que revisó el administrador: si cambió, la operación se detiene. */
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) montoEsperado: number;
  @IsOptional() @IsString() @MaxLength(100) referenciaPago?: string;
}
export class PagoLiquidacionDto { @IsOptional() @IsString() @MaxLength(100) referenciaPago?: string; }
export class FiltroComisionesDto {
  @IsOptional() @IsIn(['PENDIENTE', 'LIQUIDADA', 'ANULADA']) estado?: string;
  @IsOptional() @IsUUID() artesanoId?: string;
}
export class PrecioDto { @Type(() => Number) @IsNumber() @Min(0.01) precio: number; }
export class ModerarDto { @IsIn(['PUBLICADA', 'OCULTA']) estado: 'PUBLICADA' | 'OCULTA'; }
export class FiltroBitacoraDto {
  @IsOptional() @IsString() @MaxLength(60) entidad?: string;
  @IsOptional() @IsString() @MaxLength(80) accion?: string;
  @IsOptional() @IsUUID() entidadId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pagina?: number;
}
