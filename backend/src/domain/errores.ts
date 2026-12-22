export type TipoError =
  | 'VALIDACION' | 'NO_AUTENTICADO' | 'PROHIBIDO' | 'NO_ENCONTRADO' | 'CONFLICTO' | 'REGLA' | 'SERVICIO';

/** Error de negocio. La capa HTTP lo traduce a un código de estado. */
export class ErrorDominio extends Error {
  constructor(
    readonly tipo: TipoError,
    readonly codigo: string,
    mensaje: string,
    readonly extra: { regla?: string; campos?: Record<string, string>; datos?: unknown } = {},
  ) {
    super(mensaje);
  }
}
export const noEncontrado = (que: string) =>
  new ErrorDominio('NO_ENCONTRADO', 'NO_ENCONTRADO', `No encontramos ${que}.`);
export const prohibido = (mensaje = 'No tienes permiso para realizar esta acción.') =>
  new ErrorDominio('PROHIBIDO', 'ACCESO_DENEGADO', mensaje);
export const conflicto = (codigo: string, mensaje: string, datos?: unknown) =>
  new ErrorDominio('CONFLICTO', codigo, mensaje, { datos });
export const regla = (rn: string, codigo: string, mensaje: string, campos?: Record<string, string>) =>
  new ErrorDominio('REGLA', codigo, mensaje, { regla: rn, campos });
