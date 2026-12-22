import { imageSize } from 'image-size';
import { ErrorDominio } from '../domain/errores';

export const MAX_ARCHIVO = 5 * 1024 * 1024;
const MIN_LADO = 600;
const invalido = (campo: string, mensaje: string) =>
  new ErrorDominio('VALIDACION', 'ARCHIVO_INVALIDO', mensaje, { campos: { [campo]: mensaje } });

/** Reconoce el tipo por el contenido: el MIME que declara el navegador no es fiable. */
export function validarImagen(archivo: Express.Multer.File | undefined, minLado = MIN_LADO) {
  if (!archivo?.buffer?.length) throw invalido('fotos', 'Adjunta una imagen.');
  if (archivo.size > MAX_ARCHIVO) throw invalido('fotos', 'Cada imagen puede pesar hasta 5 MB.');
  let d: { width: number; height: number; type?: string };
  try { d = imageSize(archivo.buffer); } catch { throw invalido('fotos', 'Usa imágenes JPG, PNG o WebP.'); }
  if (!d.type || !['jpg', 'png', 'webp'].includes(d.type)) throw invalido('fotos', 'Usa imágenes JPG, PNG o WebP.');
  if (Math.min(d.width, d.height) < minLado) throw invalido('fotos', `La imagen debe medir al menos ${minLado} × ${minLado} píxeles.`);
  return { extension: d.type, mime: d.type === 'jpg' ? 'image/jpeg' : `image/${d.type}` };
}
export function validarDocumento(archivo: Express.Multer.File | undefined) {
  if (!archivo?.buffer?.length) throw invalido('archivo', 'Adjunta el documento.');
  if (archivo.size > MAX_ARCHIVO) throw invalido('archivo', 'El documento puede pesar hasta 5 MB.');
  if (archivo.buffer.subarray(0, 5).toString() === '%PDF-') return { extension: 'pdf', mime: 'application/pdf' };
  try { return validarImagen(archivo, 1); } catch { throw invalido('archivo', 'Usa un archivo PDF, JPG, PNG o WebP.'); }
}
export const mimeDe = (clave: string) =>
  ({ pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' })[clave.split('.').pop() ?? ''] ?? 'application/octet-stream';
