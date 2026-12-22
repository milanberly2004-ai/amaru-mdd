import { regla } from './errores';

export class Resena {
  id: string; autorId: string; pedidoId?: string | null; productoId?: string | null; reservaId?: string | null;
  valoracion: number; comentario: string; estado: 'PUBLICADA' | 'PENDIENTE_MODERACION' | 'OCULTA'; creadoEn: Date;

  /** RN-10: solo operaciones completadas y una reseña por operación. */
  static exigirElegible(estadoOperacion: string, yaResenada: boolean) {
    if (estadoOperacion !== 'ENTREGADO' && estadoOperacion !== 'REALIZADA') {
      throw regla('RN-10', 'OPERACION_NO_COMPLETADA', 'Podrás opinar cuando recibas el pedido o realices la experiencia.');
    }
    if (yaResenada) throw regla('RN-10', 'RESENA_DUPLICADA', 'Ya registraste una reseña para esta operación.');
  }
  escribir(valoracion: number, comentario: string) {
    const campos: Record<string, string> = {};
    if (!Number.isInteger(valoracion) || valoracion < 1 || valoracion > 5) campos.valoracion = 'Elige entre 1 y 5.';
    const texto = (comentario ?? '').trim();
    if (texto.length < 10 || texto.length > 1000) campos.comentario = 'Escribe entre 10 y 1000 caracteres.';
    if (Object.keys(campos).length) throw regla('RN-10', 'RESENA_INVALIDA', 'Revisa los datos de tu reseña.', campos);
    this.valoracion = valoracion;
    this.comentario = texto;
    // Enlaces, correos y teléfonos pasan por moderación
    this.estado = /https?:|www\.|\S+@\S+|\d[\d\s-]{7,}\d/i.test(texto) ? 'PENDIENTE_MODERACION' : 'PUBLICADA';
  }
  esEditable(dias: number, ahora = new Date()) {
    return ahora.getTime() - this.creadoEn.getTime() <= dias * 86_400_000;
  }
}
