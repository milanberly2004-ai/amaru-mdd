const e = process.env;
const desarrollo = (e.AMARU_ENTORNO ?? 'desarrollo') === 'desarrollo';

/** En desarrollo hay valores por defecto; en otro entorno, un secreto ausente detiene el arranque. */
function secreto(nombre: string): string {
  const valor = e[nombre];
  if (valor && (desarrollo || !valor.startsWith('solo-desarrollo'))) return valor;
  if (desarrollo) return `solo-desarrollo-${nombre}`;
  throw new Error(`Falta la variable de entorno ${nombre}`);
}
export const config = {
  desarrollo,
  puerto: Number(e.PUERTO ?? 3000),
  urlFrontend: e.URL_FRONTEND ?? 'http://localhost:8080',
  baseDatos: {
    host: e.DB_HOST ?? 'localhost', port: Number(e.DB_PUERTO ?? 5432),
    username: e.DB_USUARIO ?? 'amaru', password: secreto('DB_CLAVE'), database: e.DB_NOMBRE ?? 'AMARU_DB',
  },
  jwtSecreto: secreto('JWT_SECRETO'),
  cookieSegura: e.COOKIE_SEGURA ? e.COOKIE_SEGURA === 'true' : !desarrollo,
  pasarela: { modo: e.PASARELA_MODO ?? 'mock', url: e.PASARELA_URL ?? 'http://localhost:4001', secreto: secreto('PASARELA_SECRETO') },
  logistica: { modo: e.LOGISTICA_MODO ?? 'mock', url: e.LOGISTICA_URL ?? 'http://localhost:4002', secreto: secreto('LOGISTICA_SECRETO') },
  smtp: { host: e.SMTP_HOST ?? 'localhost', port: Number(e.SMTP_PUERTO ?? 1025), user: e.SMTP_USUARIO, pass: e.SMTP_CLAVE, de: e.SMTP_REMITENTE ?? 'AMARU-MDD <no-responder@amaru.test>' },
  archivos: e.ARCHIVOS_DIR ?? './archivos',
  tareas: e.TAREAS !== 'no',
};
