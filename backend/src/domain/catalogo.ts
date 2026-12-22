import { Artesano, Comunidad, Consentimiento } from './comunidad';
import { conflicto, regla } from './errores';
import { MIN_FOTOGRAFIAS } from './reglas';

export type EstadoPublicacion = 'BORRADOR' | 'PENDIENTE_APROBACION' | 'PUBLICADO' | 'PENDIENTE_CORRECCION' | 'DESPUBLICADO';

export class Foto {
  id: string; productoId?: string | null; experienciaId?: string | null;
  url: string; textoAlt: string; mime: string; tamanoBytes: number; orden: number;
}

export interface ContextoPublicacion {
  artesano: Pick<Artesano, 'estado' | 'comunidadId'>;
  consentimiento: Consentimiento | null;
  totalFotos: number;
}

/** Comportamiento común de Producto y Experiencia. */
export abstract class Publicacion {
  id: string; artesanoId: string; comunidadId?: string | null;
  nombre: string; descripcion: string; historia?: string | null; categoria: string;
  material?: string | null; tecnica?: string | null; precio: number;
  estado: EstadoPublicacion; observacion?: string | null; publicadoEn?: Date | null; creadoEn: Date;
  artesano?: Artesano; comunidad?: Comunidad; fotos?: Foto[];

  /** Datos que faltan, por campo (RN-03 y RNF-12). */
  datosFaltantes(totalFotos: number): Record<string, string> {
    const f: Record<string, string> = {};
    if (!this.nombre?.trim()) f.nombre = 'Indica el nombre.';
    if (!this.descripcion?.trim()) f.descripcion = 'Describe la pieza o la experiencia.';
    if (!this.comunidadId) f.comunidadId = 'Indica la comunidad de origen de la pieza.';
    if (!this.material?.trim()) f.material = 'Indica el material empleado.';
    if (!this.tecnica?.trim()) f.tecnica = 'Indica la técnica tradicional.';
    if (!(this.precio > 0)) f.precio = 'El precio debe ser mayor que cero.';
    if (totalFotos < MIN_FOTOGRAFIAS) f.fotos = `Sube al menos ${MIN_FOTOGRAFIAS} fotografías (hay ${totalFotos}).`;
    return f;
  }

  exigirPublicable(c: ContextoPublicacion) {
    if (c.artesano.estado !== 'VERIFICADO') {
      throw regla('RN-01', 'ARTESANO_NO_VERIFICADO', 'El artesano debe estar verificado para publicar.');
    }
    const campos = this.datosFaltantes(c.totalFotos);
    if (Object.keys(campos).length) {
      throw regla('RN-03', 'PUBLICACION_INCOMPLETA', 'Faltan datos para publicar.', campos);
    }
    if (this.comunidadId !== c.artesano.comunidadId) {
      throw regla('RN-03', 'COMUNIDAD_AJENA', 'La comunidad de origen debe ser la del artesano.', {
        comunidadId: 'Debe ser tu comunidad.',
      });
    }
    if (!c.consentimiento?.estaVigente()) {
      throw regla('RN-05', 'SIN_CONSENTIMIENTO', 'La comunidad no tiene un acuerdo de consentimiento vigente.');
    }
  }
  esPublicable(c: ContextoPublicacion): boolean {
    try { this.exigirPublicable(c); return true; } catch { return false; }
  }
  enviarARevision(c: ContextoPublicacion) {
    if (!['BORRADOR', 'PENDIENTE_CORRECCION', 'DESPUBLICADO'].includes(this.estado)) {
      throw conflicto('ESTADO_INVALIDO', 'La publicación ya está en revisión o publicada.');
    }
    this.exigirPublicable(c);
    this.estado = 'PENDIENTE_APROBACION';
    this.observacion = null;
  }
  aprobar(c: ContextoPublicacion) {
    this.exigirEnRevision();
    this.exigirPublicable(c);
    this.estado = 'PUBLICADO';
    this.publicadoEn = new Date();
  }
  observar(detalle: string) {
    this.exigirEnRevision();
    this.estado = 'PENDIENTE_CORRECCION';
    this.observacion = detalle;
  }
  despublicar(motivo: string) {
    if (this.estado !== 'PUBLICADO' && this.estado !== 'PENDIENTE_APROBACION') {
      throw conflicto('ESTADO_INVALIDO', 'La publicación no está visible ni en revisión.');
    }
    this.estado = 'DESPUBLICADO';
    this.observacion = motivo;
  }
  /** Cambiar el contenido de algo publicado obliga a revisarlo otra vez. */
  contenidoModificado() {
    if (this.estado === 'PUBLICADO') this.estado = 'PENDIENTE_APROBACION';
  }
  private exigirEnRevision() {
    if (this.estado !== 'PENDIENTE_APROBACION') {
      throw conflicto('ESTADO_INVALIDO', 'La publicación no está pendiente de aprobación.');
    }
  }
}

export class Producto extends Publicacion {
  tipo: 'FISICO' | 'DIGITAL';
  dimensiones?: string | null; pesoGramos?: number | null;
  stock: number; archivoDigitalUrl?: string | null;

  datosFaltantes(totalFotos: number) {
    const f = super.datosFaltantes(totalFotos);
    if (this.tipo === 'FISICO' && !(this.stock > 0)) f.stock = 'Indica cuántas piezas tienes.';
    if (this.tipo === 'DIGITAL' && !this.archivoDigitalUrl) f.archivoDigital = 'Sube el archivo que recibirá el comprador.';
    return f;
  }
  /** Un archivo digital no se agota. */
  hayStock(cantidad: number) {
    return this.tipo === 'DIGITAL' || this.stock >= cantidad;
  }
  descontarStock(cantidad: number) {
    if (!Number.isInteger(cantidad) || cantidad <= 0) throw regla('RN-08', 'CANTIDAD_INVALIDA', 'La cantidad debe ser un entero positivo.');
    if (!this.hayStock(cantidad)) {
      throw conflicto('STOCK_INSUFICIENTE', `Solo quedan ${this.stock} unidades de «${this.nombre}».`, { productoId: this.id, disponible: this.stock });
    }
    if (this.tipo === 'FISICO') this.stock -= cantidad;
  }
}

export class Experiencia extends Publicacion {
  itinerario: { hora: string; actividad: string }[];
  requisitos?: string | null; incluye?: string | null; noIncluye?: string | null; puntoEncuentro?: string | null;
  duracionMinutos: number; aforo: number;

  /** No se altera lo que ya reservó un turista. */
  esEditable(reservasConfirmadasPendientes: number) {
    return reservasConfirmadasPendientes === 0;
  }
}

export class CupoFecha {
  id: string; experienciaId: string; fecha: string; horaInicio: string;
  cuposTotales: number; cuposLibres: number; habilitado: boolean; declaradoPor: string;

  inicio(): Date {
    return new Date(`${this.fecha}T${this.horaInicio.slice(0, 5)}:00-05:00`);
  }
  cupoDisponible(ahora = new Date()): number {
    return this.habilitado && this.inicio() > ahora ? this.cuposLibres : 0;
  }
  /** RN-06 */
  exigirCupo(n: number, ahora = new Date()) {
    if (!Number.isInteger(n) || n <= 0) throw regla('RN-06', 'PARTICIPANTES_INVALIDOS', 'Indica al menos un participante.');
    const libres = this.cupoDisponible(ahora);
    if (n > libres) {
      throw conflicto('CUPO_INSUFICIENTE', libres ? `Solo quedan ${libres} cupos para esa fecha.` : 'Esa fecha ya no tiene cupos.', { disponible: libres });
    }
  }
  bloquear(n: number, ahora = new Date()) {
    this.exigirCupo(n, ahora);
    this.cuposLibres -= n;
  }
  liberar(n: number) {
    this.cuposLibres = Math.min(this.cuposTotales, this.cuposLibres + n);
  }
  /** Cambia la capacidad sin dejar fuera a quienes ya reservaron. */
  redefinir(totales: number, aforo: number) {
    if (totales > aforo) throw regla('RN-06', 'SUPERA_AFORO', `Los cupos no pueden superar el aforo (${aforo}).`);
    const ocupados = (this.cuposTotales ?? 0) - (this.cuposLibres ?? 0);
    if (totales < ocupados) throw regla('RN-06', 'CUPOS_OCUPADOS', `Ya hay ${ocupados} cupos reservados en esa fecha.`);
    this.cuposTotales = totales;
    this.cuposLibres = totales - ocupados;
  }
}
