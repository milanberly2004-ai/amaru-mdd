import { regla } from './errores';
import { Rol, fechaLima } from './reglas';

export class Comunidad {
  id: string; nombre: string; pueblo: string; region: string;
  historia?: string | null; imagenUrl?: string | null; permiteRecojo: boolean;
}

export class Usuario {
  id: string; nombre: string; email: string; passwordHash: string; telefono?: string | null;
  rol: Rol; comunidadId?: string | null; activo: boolean; creadoEn: Date;
}

export class Consentimiento {
  id: string; comunidadId: string; documentoUrl: string;
  estado: 'PENDIENTE' | 'VIGENTE' | 'RETIRADO';
  vigenteDesde: string; vigenteHasta: string;
  validadoPor?: string | null; validadoEn?: Date | null;
  retiradoEn?: Date | null; motivoRetiro?: string | null; creadoEn: Date;

  /** RN-05 */
  estaVigente(ahora = new Date()): boolean {
    const hoy = fechaLima(ahora);
    return this.estado === 'VIGENTE' && this.vigenteDesde <= hoy && hoy <= this.vigenteHasta;
  }
  validar(usuarioId: string) {
    if (this.estado !== 'PENDIENTE') throw regla('RN-05', 'CONSENTIMIENTO_NO_PENDIENTE', 'Este acuerdo ya fue validado o retirado.');
    this.estado = 'VIGENTE';
    this.validadoPor = usuarioId;
    this.validadoEn = new Date();
  }
  retirar(motivo: string) {
    if (this.estado !== 'VIGENTE') throw regla('RN-05', 'CONSENTIMIENTO_NO_VIGENTE', 'Solo se puede retirar un acuerdo validado.');
    this.estado = 'RETIRADO';
    this.retiradoEn = new Date();
    this.motivoRetiro = motivo;
  }
}

export class DocumentoArtesano {
  id: string; artesanoId: string; tipo: 'CONSTANCIA_COMUNAL' | 'IDENTIDAD' | 'OTRO'; archivoUrl: string; creadoEn: Date;
}

export class Artesano {
  id: string; usuarioId: string; comunidadId: string;
  biografia?: string | null; especialidad?: string | null; fotoUrl?: string | null; cuentaLiquidacion?: string | null;
  estado: 'PENDIENTE' | 'VERIFICADO' | 'OBSERVADO';
  observacion?: string | null; verificadoPor?: string | null; verificadoEn?: Date | null;
  comisionAplicada?: number | null; creadoEn: Date;
  usuario?: Usuario; comunidad?: Comunidad; documentos?: DocumentoArtesano[];

  /** RN-01 */
  exigirVerificado() {
    if (this.estado !== 'VERIFICADO') {
      throw regla('RN-01', 'ARTESANO_NO_VERIFICADO', 'Tu perfil aún no está verificado. Completa tu solicitud para poder publicar.');
    }
  }
  /** RN-01: la verificación exige la constancia de la autoridad comunal. */
  verificar(adminId: string, documentos: DocumentoArtesano[]) {
    if (this.estado === 'VERIFICADO') throw regla('RN-01', 'YA_VERIFICADO', 'El artesano ya está verificado.');
    if (!documentos.some((d) => d.tipo === 'CONSTANCIA_COMUNAL')) {
      throw regla('RN-01', 'FALTA_CONSTANCIA', 'Falta la constancia emitida por la autoridad comunal.');
    }
    this.estado = 'VERIFICADO';
    this.verificadoPor = adminId;
    this.verificadoEn = new Date();
    this.observacion = null;
  }
  observar(detalle: string) {
    if (this.estado === 'VERIFICADO') throw regla('RN-01', 'YA_VERIFICADO', 'El artesano ya está verificado.');
    this.estado = 'OBSERVADO';
    this.observacion = detalle;
  }
  /** Al corregir la documentación, la solicitud vuelve a la bandeja. */
  reenviarSolicitud() {
    if (this.estado === 'OBSERVADO') this.estado = 'PENDIENTE';
  }
}
