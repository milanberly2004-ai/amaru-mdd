/**
 * Pruebas de integración sobre PostgreSQL real, con schema.sql y seed.sql.
 * Variables: DB_HOST, DB_PUERTO, DB_USUARIO, DB_CLAVE. Crea y borra la base AMARU_TEST.
 */
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import { mkdtempSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { Client } from 'pg';
import request from 'supertest';
import { DataSource } from 'typeorm';

process.env.NODE_ENV = 'test';
process.env.TAREAS = 'no';
process.env.DB_NOMBRE = 'AMARU_TEST';
process.env.ARCHIVOS_DIR = mkdtempSync(join(tmpdir(), 'amaru-'));

import { AppModule, configurar } from '../app.module';
import { ErrorDominio } from '../domain/errores';
import { EventoLogistico, LogisticsOperator, MailService, PaymentGateway, ResultadoCobro } from '../domain/puertos';
import { firmaValida, firmar } from '../infrastructure/adaptadores';
import { config } from '../infrastructure/config';
import { EnviosService } from '../modules/envios.service';
import { PagosService } from '../modules/pagos.service';
import { Notificaciones } from '../modules/soporte.service';

const raiz = join(__dirname, '../../../database');
const u = (grupo: number, n: number) => `${String(grupo).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const png = readFileSync(join(raiz, 'semilla/privado/semilla-firma.png'));
const pdf = readFileSync(join(raiz, 'semilla/privado/semilla-constancia.pdf'));
const foto = readFileSync(join(raiz, '../frontend/public/semilla/collar-1.jpg'));

class PasarelaPrueba extends PaymentGateway {
  resultados = new Map<string, ResultadoCobro>();
  cobros: { referencia: string; monto: number }[] = [];
  reembolsos = new Map<string, number>();
  caida = false;
  async cobrar(p: { referencia: string; monto: number }) {
    if (this.caida) throw new ErrorDominio('SERVICIO', 'SERVICIO_NO_DISPONIBLE', 'caída');
    this.cobros.push(p);
    return { urlPago: `http://pasarela.test/${p.referencia}` };
  }
  async consultar(ref: string) { return this.resultados.get(ref) ?? { estado: 'PENDIENTE' as const }; }
  async reembolsar(p: { monto: number; idempotencyKey: string }) { this.reembolsos.set(p.idempotencyKey, p.monto); return { transaccionId: `RF-${p.idempotencyKey}` }; }
  manejarCallback(cuerpo: Buffer, firma?: string) { return firmaValida(cuerpo, firma, config.pasarela.secreto) ? JSON.parse(cuerpo.toString()) : null; }
}
class LogisticaPrueba extends LogisticsOperator {
  rechazar = false;
  async crearEnvio(p: { referencia: string }) {
    if (this.rechazar) throw new ErrorDominio('CONFLICTO', 'RECHAZADO_POR_PROVEEDOR', 'Sin capacidad.');
    return { operador: 'Prueba', codigo: `G-${p.referencia}` };
  }
  async obtenerTracking(codigo: string): Promise<EventoLogistico> { return { codigo, estado: 'ENVIADO', detalle: '' }; }
  registrarEntrega(cuerpo: Buffer, firma?: string) { return firmaValida(cuerpo, firma, config.logistica.secreto) ? JSON.parse(cuerpo.toString()) : null; }
}
class CorreoPrueba extends MailService {
  enviados: { para: string; asunto: string; texto: string }[] = [];
  fallar = false;
  async enviarNotificacion(c: never) { if (this.fallar) throw new Error('SMTP caído'); this.enviados.push(c); }
  async enviarComprobante(c: never) { return this.enviarNotificacion(c); }
}

let app: NestExpressApplication, ds: DataSource;
const pasarela = new PasarelaPrueba(), logistica = new LogisticaPrueba(), correo = new CorreoPrueba();
const tokens: Record<string, string> = {};
const conexion = (database: string) => new Client({ host: config.baseDatos.host, port: config.baseDatos.port, user: config.baseDatos.username, password: config.baseDatos.password, database });

type Metodo = 'get' | 'post' | 'put' | 'patch' | 'delete';
const api = (quien: string | null, metodo: Metodo, ruta: string, cuerpo?: object) => {
  const r = request(app.getHttpServer())[metodo](`/api/v1${ruta}`);
  if (quien) r.set('Authorization', `Bearer ${tokens[quien]}`);
  return cuerpo ? r.send(cuerpo) : r;
};
const fila = async (sql: string, p: unknown[] = []) => (await ds.query(sql, p))[0];
const callback = (cuerpo: object, firma?: string) => {
  const t = JSON.stringify(cuerpo);
  return request(app.getHttpServer()).post('/api/v1/pagos/callback').set('content-type', 'application/json').set('x-firma', firma ?? firmar(t, config.pasarela.secreto)).send(t);
};
const pagar = (quien: string, ruta: string, clave = randomUUID()) => api(quien, 'post', `${ruta}/pagar`).set('Idempotency-Key', clave);
const autorizar = (pago: { id: string; monto: number }) => callback({ eventoId: randomUUID(), referencia: pago.id, estado: 'AUTORIZADO', transaccionId: `TX-${pago.id}`, monto: pago.monto });
async function pedir(quien: string, items: [number, number][], modalidad = 'ENVIO', departamento = 'Lima') {
  for (const [p, cantidad] of items) await api(quien, 'put', `/carrito/${u(4, p)}`, { cantidad }).expect(200);
  const dir = await api(quien, 'post', '/pedidos/direcciones', { destinatario: 'Persona', telefono: '900000000', departamento, provincia: 'Lima', distrito: 'Lima', linea: 'Calle 1' }).expect(201);
  return api(quien, 'post', '/pedidos', { modalidad, direccionId: dir.body.id });
}
const cupoLibre = async (exp: number, dias: number) => fila(`SELECT id, cupos_libres libres FROM cupo_fecha WHERE experiencia_id = $1 AND fecha = (now() AT TIME ZONE 'America/Lima')::date + $2::int`, [u(5, exp), dias]);

beforeAll(async () => {
  const admin = conexion('postgres');
  await admin.connect();
  await admin.query('DROP DATABASE IF EXISTS "AMARU_TEST" WITH (FORCE)');
  await admin.query('CREATE DATABASE "AMARU_TEST"');
  await admin.end();
  const c = conexion('AMARU_TEST');
  await c.connect();
  try {
    for (const f of ['schema.sql', 'seed.sql']) await c.query(readFileSync(join(raiz, f), 'utf8'));
  } finally { await c.end(); }
  const m = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PaymentGateway).useValue(pasarela).overrideProvider(LogisticsOperator).useValue(logistica).overrideProvider(MailService).useValue(correo).compile();
  app = m.createNestApplication<NestExpressApplication>({ rawBody: true, logger: false });
  configurar(app);
  await app.init();
  ds = app.get(DataSource);
  await Promise.all(['admin', 'coordinador', 'rosa', 'dario', 'elena', 'marcos', 'nelly', 'lucia', 'tomas'].map(async (n) => {
    tokens[n] = (await api(null, 'post', '/auth/login', { email: `${n}@amaru.test`, clave: 'Amaru2026!' }).expect(200)).body.acceso;
  }));
});
afterAll(async () => {
  await app?.get(Notificaciones).enviarPendientes();
  await app?.close();
});

describe('Autenticación y permisos', () => {
  it('exige sesión y limita por rol, dejando constancia (RN-12)', async () => {
    await api(null, 'get', '/pedidos').expect(401);
    const casos: [string, Metodo, string, object?][] = [
      ['lucia', 'get', '/admin/bandeja'], ['rosa', 'get', '/admin/bitacora'], ['coordinador', 'post', '/liquidaciones', {}], ['rosa', 'post', '/liquidaciones', {}],
      ['lucia', 'post', '/productos', {}], ['admin', 'post', '/pedidos', {}], ['rosa', 'post', '/reservas', {}], ['rosa', 'put', `/experiencias/${u(5, 1)}/cupos`, {}],
      ['lucia', 'get', '/comisiones'], ['admin', 'post', `/consentimientos/${u(1, 1)}/retirar`, {}],
    ];
    for (const [q, m, r, c] of casos) expect([q, r, (await api(q, m, r, c)).status]).toEqual([q, r, 403]);
    expect((await fila(`SELECT count(*)::int n FROM bitacora_auditoria WHERE accion = 'ACCESO_DENEGADO'`)).n).toBe(casos.length);
  });
  it('no permite registrarse como administrador', async () => {
    await api(null, 'post', '/auth/registro', { nombre: 'Intruso', email: 'x@t.pe', clave: '12345678', rol: 'ADMINISTRADOR' }).expect(400);
  });
  it('rota el refresh token y revoca la familia si se reutiliza', async () => {
    const cookie = (r: request.Response) => (r.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    const uno = cookie(await api(null, 'post', '/auth/login', { email: 'lucia@amaru.test', clave: 'Amaru2026!' }));
    const dos = cookie(await api(null, 'post', '/auth/refresh').set('Cookie', uno).expect(200));
    await api(null, 'post', '/auth/refresh').set('Cookie', uno).expect(401);
    await api(null, 'post', '/auth/refresh').set('Cookie', dos).expect(401);
  });
  it('no muestra pedidos ni envíos ajenos', async () => {
    await api('tomas', 'get', `/pedidos/${u(6, 1)}`).expect(404);
    await api('dario', 'post', `/envios/${u(7, 5)}/preparar`).expect(403);
    await api('elena', 'get', `/envios/${u(7, 5)}/tracking`).expect(404);
  });
});

describe('CU-02 y CU-07: publicar y aprobar', () => {
  let id: string;
  it('valida, sube fotos, envía a revisión, observa y aprueba', async () => {
    const r = await api('rosa', 'post', '/productos', { tipo: 'FISICO', nombre: 'Pulsera de semillas', categoria: 'Semillería', precio: 18, stock: 4 }).expect(201);
    id = r.body.id;
    const falta = await api('rosa', 'post', `/productos/${id}/publicar`).expect(422);
    expect(falta.body.regla).toBe('RN-03');
    expect(Object.keys(falta.body.campos).sort()).toEqual(['comunidadId', 'descripcion', 'fotos', 'material', 'tecnica']);
    await api('rosa', 'patch', `/productos/${id}`, { descripcion: 'Pulsera ajustable', comunidadId: u(1, 1), material: 'Semillas', tecnica: 'Ensartado' }).expect(200);
    await api('rosa', 'post', `/productos/${id}/fotos`).attach('fotos', Buffer.from('no soy una imagen'), { filename: 'a.jpg', contentType: 'image/jpeg' }).expect(400);
    await api('rosa', 'post', `/productos/${id}/fotos`).attach('fotos', png, 'chica.png').expect(400);
    await api('rosa', 'post', `/productos/${id}/fotos`).attach('fotos', foto, '1.jpg').attach('fotos', foto, '2.jpg').attach('fotos', foto, '3.jpg').expect(201);
    expect((await api('rosa', 'post', `/productos/${id}/publicar`).expect(200)).body.estado).toBe('PENDIENTE_APROBACION');
    await api(null, 'get', `/productos/${id}`).expect(404);
    await api('admin', 'post', `/admin/publicaciones/productos/${id}/observar`, { observacion: 'Agrega las medidas.' }).expect(200);
    await api('rosa', 'post', `/productos/${id}/publicar`).expect(200);
    await api('admin', 'post', `/admin/publicaciones/productos/${id}/aprobar`).expect(200);
    await api(null, 'get', `/productos/${id}`).expect(200);
    const acciones = await ds.query('SELECT accion FROM bitacora_auditoria WHERE entidad_id = $1 ORDER BY id', [id]);
    expect(acciones.map((a: { accion: string }) => a.accion)).toEqual(expect.arrayContaining(['ENVIAR_A_REVISION', 'OBSERVAR_PUBLICACION', 'APROBAR_PUBLICACION']));
  });
  it('un cambio de contenido vuelve a revisión; el precio no', async () => {
    expect((await api('rosa', 'patch', `/productos/${id}`, { precio: 20 }).expect(200)).body.estado).toBe('PUBLICADO');
    expect((await api('rosa', 'patch', `/productos/${id}`, { nombre: 'Pulsera de huayruro' }).expect(200)).body.estado).toBe('PENDIENTE_APROBACION');
  });
  it('RN-01: el artesano pendiente no publica hasta ser verificado', async () => {
    const datos = { tipo: 'FISICO', nombre: 'Remo tallado', categoria: 'Tallado', precio: 90, stock: 1 };
    expect((await api('marcos', 'post', '/productos', datos).expect(422)).body.regla).toBe('RN-01');
    await api('admin', 'post', `/admin/artesanos/${u(3, 4)}/observar`, { observacion: 'La constancia no se lee.' }).expect(200);
    await api('marcos', 'post', '/artesanos/mi-perfil/documentos').field('tipo', 'CONSTANCIA_COMUNAL').attach('archivo', pdf, 'c.pdf').expect(201);
    await api('admin', 'post', `/admin/artesanos/${u(3, 4)}/aprobar`).expect(200);
    await api('marcos', 'post', '/productos', datos).expect(201);
  });
  it('RN-05: con el acuerdo vencido no se envía a revisión', async () => {
    const r = await api('nelly', 'post', '/productos', { tipo: 'FISICO', nombre: 'Bolso', categoria: 'Tejido', precio: 60, stock: 2, descripcion: 'Bolso', comunidadId: u(1, 3), material: 'Algodón', tecnica: 'Telar' }).expect(201);
    await api('nelly', 'post', `/productos/${r.body.id}/fotos`).attach('fotos', foto, '1.jpg').attach('fotos', foto, '2.jpg').attach('fotos', foto, '3.jpg').expect(201);
    expect((await api('nelly', 'post', `/productos/${r.body.id}/publicar`).expect(422)).body.regla).toBe('RN-05');
  });
});

describe('CU-04 y CU-08: comprar', () => {
  it('no descuenta stock hasta el pago; el pago confirma, cobra una vez y avisa', async () => {
    const antes = (await fila('SELECT stock FROM producto WHERE id = $1', [u(4, 1)])).stock;
    const p = (await pedir('lucia', [[1, 2], [2, 1], [5, 1]]).then((r) => { expect(r.status).toBe(201); return r; })).body;
    expect([p.subtotal, p.costoEnvio, p.total]).toEqual([186, 44, 230]); // dos artesanos con envío
    expect((await fila('SELECT stock FROM producto WHERE id = $1', [u(4, 1)])).stock).toBe(antes);

    await api('lucia', 'post', `/pedidos/${p.id}/pagar`).expect(400); // sin Idempotency-Key
    await pagar('tomas', `/pedidos/${p.id}`).expect(404);
    const clave = randomUUID();
    const [a, b] = await Promise.all([pagar('lucia', `/pedidos/${p.id}`, clave), pagar('lucia', `/pedidos/${p.id}`)]);
    expect(a.body.id).toBe(b.body.id);
    expect((await pagar('lucia', `/pedidos/${p.id}`, clave)).body.id).toBe(a.body.id);

    const evento = { eventoId: randomUUID(), referencia: a.body.id, estado: 'AUTORIZADO', transaccionId: 'TX-1', monto: 230 };
    await callback(evento, 'falsa').expect(401);
    const r = await Promise.all([callback(evento), callback(evento), ...Array.from({ length: 8 }, () => callback({ ...evento, eventoId: randomUUID() }))]);
    expect(r.every((x) => x.status === 200)).toBe(true);
    expect(r.filter((x) => x.body.resultado === 'AUTORIZADO')).toHaveLength(1);

    expect((await fila('SELECT stock FROM producto WHERE id = $1', [u(4, 1)])).stock).toBe(antes - 2);
    const d = (await api('lucia', 'get', `/pedidos/${p.id}`).expect(200)).body;
    expect([d.estado, d.envios.length, !!d.comprobante]).toEqual(['PAGADO', 2, true]);
    const com = await ds.query('SELECT base::float8 base, monto::float8 monto, elegible_desde FROM comision WHERE pedido_id = $1 ORDER BY base', [p.id]);
    expect(com).toEqual([{ base: 80, monto: 8, elegible_desde: null }, { base: 106, monto: 10.6, elegible_desde: null }]);
    expect((await api('lucia', 'get', '/carrito')).body.items).toHaveLength(0);
    await app.get(Notificaciones).enviarPendientes();
    expect(correo.enviados.some((c) => c.para === 'lucia@amaru.test' && c.asunto.startsWith('Comprobante'))).toBe(true);
    expect(correo.enviados.some((c) => c.para === 'rosa@amaru.test' && c.texto.includes('5 días hábiles'))).toBe(true);
    await api('lucia', 'get', `/pedidos/${p.id}/descargas/${u(4, 5)}`).expect(404); // el archivo semilla no está en este almacén
  });
  it('rechazo: conserva stock y carrito y permite reintentar', async () => {
    const p = (await pedir('lucia', [[3, 1]])).body;
    const pago = (await pagar('lucia', `/pedidos/${p.id}`)).body;
    await callback({ eventoId: randomUUID(), referencia: pago.id, estado: 'RECHAZADO', motivo: 'Fondos insuficientes', monto: pago.monto }).expect(200);
    const v = (await api('lucia', 'get', `/pagos/${pago.id}`)).body;
    expect([v.estado, v.motivoRechazo, v.estadoOperacion]).toEqual(['RECHAZADO', 'Fondos insuficientes', 'PENDIENTE_PAGO']);
    expect((await api('lucia', 'get', '/carrito')).body.items).toHaveLength(1);
    const otro = (await pagar('lucia', `/pedidos/${p.id}`)).body;
    expect(otro.id).not.toBe(pago.id);
    // la autorización tardía del primer cobro se devuelve
    await autorizar(pago);
    await app.get(PagosService).procesarReembolsos();
    expect(pasarela.reembolsos.get(`tardio-${pago.id}`)).toBe(pago.monto);
    await api('lucia', 'put', `/carrito/${u(4, 3)}`, { cantidad: 0 });
  });
  it('sin respuesta: concilia antes de volver a cobrar', async () => {
    const p = (await pedir('tomas', [[6, 1]], 'RECOJO')).body;
    expect(p.modalidad).toBe('DIGITAL');
    const pago = (await pagar('tomas', `/pedidos/${p.id}`)).body;
    pasarela.resultados.set(pago.id, { estado: 'AUTORIZADO', transaccionId: 'TX-CONC', monto: pago.monto });
    await pagar('tomas', `/pedidos/${p.id}`).expect(409); // ya estaba cobrado
    const d = (await api('tomas', 'get', `/pedidos/${p.id}`)).body;
    expect(d.estado).toBe('ENTREGADO');
    expect((await fila('SELECT elegible_desde e FROM comision WHERE pedido_id = $1', [p.id])).e).toBeTruthy();
  });
  it('importe distinto: no confirma', async () => {
    const p = (await pedir('tomas', [[1, 1]])).body;
    const pago = (await pagar('tomas', `/pedidos/${p.id}`)).body;
    expect((await callback({ eventoId: randomUUID(), referencia: pago.id, estado: 'AUTORIZADO', transaccionId: 'TX-2', monto: 1 })).body.resultado).toBe('INCONSISTENTE');
    expect((await api('tomas', 'get', `/pedidos/${p.id}`)).body.estado).toBe('PENDIENTE_PAGO');
    await api('tomas', 'put', `/carrito/${u(4, 1)}`, { cantidad: 0 });
  });
  it('dos compradores pagan la última pieza: uno la obtiene y el otro recibe su dinero', async () => {
    const pagos = [];
    for (const q of ['lucia', 'tomas']) {
      const p = (await pedir(q, [[4, 1]])).body;
      pagos.push((await pagar(q, `/pedidos/${p.id}`)).body);
    }
    const r = await Promise.all(pagos.map(autorizar));
    expect(r.map((x) => x.body.resultado).sort()).toEqual(['AUTORIZADO', 'REEMBOLSO']);
    expect((await fila('SELECT stock FROM producto WHERE id = $1', [u(4, 4)])).stock).toBe(0);
    await app.get(PagosService).procesarReembolsos();
    expect([...pasarela.reembolsos.keys()].filter((k) => k.startsWith('sin-disponibilidad'))).toHaveLength(1);
    for (const q of ['lucia', 'tomas']) await api(q, 'put', `/carrito/${u(4, 4)}`, { cantidad: 0 }).catch(() => undefined);
  });
  it('rechaza cantidades sin stock y zonas sin cobertura', async () => {
    expect((await pedir('lucia', [[3, 50]])).body.codigo).toBe('STOCK_INSUFICIENTE');
    expect((await pedir('lucia', [[3, 1]], 'ENVIO', 'Loreto')).body.codigo).toBe('SIN_COBERTURA');
    await api('lucia', 'put', `/carrito/${u(4, 3)}`, { cantidad: 0 });
  });
  it('si el correo falla, la operación se conserva y el aviso se reintenta', async () => {
    correo.fallar = true;
    const p = (await pedir('lucia', [[5, 1]])).body;
    await autorizar((await pagar('lucia', `/pedidos/${p.id}`)).body);
    await app.get(Notificaciones).enviarPendientes();
    correo.fallar = false;
    expect((await api('lucia', 'get', `/pedidos/${p.id}`)).body.estado).toBe('ENTREGADO');
    expect((await fila(`SELECT count(*)::int n FROM notificacion WHERE estado = 'PENDIENTE' AND intentos > 0`)).n).toBeGreaterThan(0);
  });
});

describe('CU-09 y CU-06: envío y reseña', () => {
  const aviso = (cuerpo: object) => { const t = JSON.stringify(cuerpo); return request(app.getHttpServer()).post('/api/v1/envios/callback').set('content-type', 'application/json').set('x-firma', firmar(t, config.logistica.secreto)).send(t); };
  it('prepara, despacha, exige evidencia y habilita la comisión', async () => {
    const id = u(7, 5);
    await api('rosa', 'post', `/envios/${id}/enviar`).expect(409); // sin preparar
    await api('rosa', 'post', `/envios/${id}/preparar`).expect(200);
    logistica.rechazar = true;
    await api('rosa', 'post', `/envios/${id}/enviar`).expect(409);
    logistica.rechazar = false;
    const e = (await api('rosa', 'post', `/envios/${id}/enviar`).expect(200)).body;
    expect(e.estado).toBe('ENVIADO');
    await api('rosa', 'post', `/envios/${id}/entregar`).field('tipo', 'FOTO').field('recibidoPor', 'Yo misma').attach('evidencia', png, 'e.png').expect(403);
    const evento = { codigo: e.codigoSeguimiento, estado: 'ENTREGADO', detalle: 'Entregado' };
    await aviso(evento).expect(200);
    expect((await fila('SELECT estado FROM envio WHERE id = $1', [id])).estado).toBe('ENVIADO'); // sin evidencia no cambia
    await api('tomas', 'post', '/resenas', { pedidoId: u(6, 5), productoId: u(4, 1), valoracion: 5, comentario: 'Todavía no llega' }).expect(422);
    await aviso({ ...evento, evidencia: { tipo: 'FIRMA', mime: 'image/png', base64: png.toString('base64'), recibidoPor: 'Tomás' } }).expect(200);
    expect((await api('tomas', 'get', `/pedidos/${u(6, 5)}`)).body.estado).toBe('ENTREGADO');
    expect((await fila('SELECT elegible_desde e FROM comision WHERE id = $1', [u(9, 5)])).e).toBeTruthy();
    await api('tomas', 'get', `/envios/${id}/evidencia`).expect(200).expect('content-type', 'image/png');
  });
  it('permite una sola reseña por pedido (RN-10)', async () => {
    const datos = { pedidoId: u(6, 5), productoId: u(4, 1), valoracion: 5, comentario: 'Hermoso trabajo de semillas' };
    const r = await Promise.all([api('tomas', 'post', '/resenas', datos), api('tomas', 'post', '/resenas', datos)]);
    expect(r.map((x) => x.status).sort()).toEqual([201, 422]);
    await api('lucia', 'post', '/resenas', { ...datos, pedidoId: u(6, 3) }).expect(404); // pedido ajeno
  });
  it('RN-09: marca en riesgo lo vencido, una vez', async () => {
    expect(await app.get(EnviosService).marcarVencidos()).toBe(1);
    expect(await app.get(EnviosService).marcarVencidos()).toBe(0);
    expect((await api('admin', 'get', '/envios/en-riesgo')).body.map((e: { codigo: string }) => e.codigo)).toContain('AM-DEMO0006');
  });
});

describe('CU-05 y CU-10: reservar', () => {
  const reservar = async (quien: string, dias: number, participantes: number) => api(quien, 'post', '/reservas', { experienciaId: u(5, 1), cupoFechaId: (await cupoLibre(1, dias)).id, participantes });
  it('consultar y crear no bloquean cupos; pagar sí; cancelar los libera', async () => {
    const cal = (await api(null, 'get', `/experiencias/${u(5, 1)}/calendario`).expect(200)).body;
    expect(cal.length).toBeGreaterThanOrEqual(30);
    const r = (await reservar('lucia', 20, 2)).body;
    expect(r.total).toBe(240);
    expect((await cupoLibre(1, 20)).libres).toBe(6);
    const pago = (await pagar('lucia', `/reservas/${r.id}`)).body;
    await autorizar(pago).expect(200);
    expect((await cupoLibre(1, 20)).libres).toBe(4);
    expect((await api('coordinador', 'get', '/reservas')).body.some((x: { id: string }) => x.id === r.id)).toBe(true);
    await api('coordinador', 'post', `/reservas/${r.id}/realizar`).expect(422); // aún no ocurre
    await api('tomas', 'post', `/reservas/${r.id}/cancelar`, {}).expect(404);
    expect((await api('lucia', 'get', `/reservas/${r.id}/cancelacion`)).body).toEqual({ porcentaje: 100, monto: 240 });
    expect((await api('lucia', 'post', `/reservas/${r.id}/cancelar`, {}).expect(200)).body.estado).toBe('CANCELADA');
    await app.get(PagosService).procesarReembolsos();
    expect(pasarela.reembolsos.get(`reserva-${r.id}`)).toBe(240);
    expect((await cupoLibre(1, 20)).libres).toBe(6);
    expect((await fila('SELECT estado FROM comision WHERE reserva_id = $1', [r.id])).estado).toBe('ANULADA');
  });
  it('RN-06: no supera el aforo, tampoco con pagos simultáneos', async () => {
    expect((await reservar('lucia', 21, 7)).body.codigo).toBe('CUPO_INSUFICIENTE');
    expect((await reservar('lucia', 5, 1)).status).toBe(409); // fecha agotada
    const pagos = [];
    for (const q of ['lucia', 'tomas']) pagos.push((await pagar(q, `/reservas/${(await reservar(q, 21, 4)).body.id}`)).body);
    const r = await Promise.all(pagos.map(autorizar));
    expect(r.map((x) => x.body.resultado).sort()).toEqual(['AUTORIZADO', 'REEMBOLSO']);
    expect((await cupoLibre(1, 21)).libres).toBe(2);
  });
  it('RN-07: a 36 horas devuelve la mitad; la comunidad devuelve todo', async () => {
    expect((await api('tomas', 'get', `/reservas/${u(11, 4)}/cancelacion`)).body).toEqual({ porcentaje: 50, monto: 60 });
    expect((await api('coordinador', 'post', `/reservas/${u(11, 3)}/cancelar`, { motivo: 'Lluvias' }).expect(200)).body.montoReembolso).toBe(140);
  });
  it('RN-07: sin reembolso exige confirmación explícita', async () => {
    const en3h = `(now() AT TIME ZONE 'America/Lima' + interval '3 hours')`;
    await ds.query(`DELETE FROM cupo_fecha c WHERE experiencia_id = $1 AND fecha = ${en3h}::date AND NOT EXISTS (SELECT 1 FROM reserva WHERE cupo_fecha_id = c.id)`, [u(5, 1)]);
    await ds.query(`UPDATE cupo_fecha SET fecha = ${en3h}::date, hora_inicio = ${en3h}::time WHERE id = (SELECT cupo_fecha_id FROM reserva WHERE id = $1)`, [u(11, 4)]);
    expect((await api('tomas', 'get', `/reservas/${u(11, 4)}/cancelacion`)).body.porcentaje).toBe(0);
    expect((await api('tomas', 'post', `/reservas/${u(11, 4)}/cancelar`, {}).expect(422)).body.codigo).toBe('CONFIRMAR_SIN_REEMBOLSO');
    expect((await api('tomas', 'post', `/reservas/${u(11, 4)}/cancelar`, { aceptaSinReembolso: true }).expect(200)).body.montoReembolso).toBe(0);
  });
  it('el coordinador declara cupos dentro del aforo y de su comunidad', async () => {
    const fecha = new Date(Date.now() + 45 * 864e5).toISOString().slice(0, 10);
    const d = { fechas: [fecha], cupos: 5, horaInicio: '09:00', habilitado: true };
    await api('coordinador', 'put', `/experiencias/${u(5, 1)}/cupos`, d).expect(200);
    expect((await api('coordinador', 'put', `/experiencias/${u(5, 1)}/cupos`, { ...d, cupos: 7 }).expect(422)).body.regla).toBe('RN-06');
  });
  it('marcar realizada habilita la comisión y la reseña', async () => {
    await api('coordinador', 'post', `/reservas/${u(11, 2)}/realizar`).expect(200);
    await api('tomas', 'post', '/resenas', { reservaId: u(11, 2), valoracion: 4, comentario: 'Aprendimos muchísimo' }).expect(201);
  });
});

describe('CU-11: liquidar comisiones', () => {
  const hoy = new Date().toISOString().slice(0, 10);
  const periodo = { artesanoId: u(3, 1), desde: '2020-01-01', hasta: hoy };
  it('incluye solo lo cumplido, no duplica y registra en bitácora', async () => {
    const v = (await api('admin', 'post', '/liquidaciones/previsualizar', periodo).expect(200)).body;
    expect(v.incluidas.length).toBeGreaterThan(0);
    expect(v.excluidas.length).toBeGreaterThan(0);
    expect(v.incluidas.every((c: { elegibleDesde: string }) => c.elegibleDesde)).toBe(true);
    expect((await api('admin', 'post', '/liquidaciones', { ...periodo, montoEsperado: 1 }).expect(409)).body.codigo).toBe('MONTO_DISTINTO');
    const datos = { ...periodo, montoEsperado: v.montoArtesano };
    const r = await Promise.all([api('admin', 'post', '/liquidaciones', datos), api('admin', 'post', '/liquidaciones', datos)]);
    expect(r.map((x) => x.status).sort()).toEqual([201, 422]);
    const l = r.find((x) => x.status === 201)!.body;
    expect([l.montoArtesano, l.operaciones, l.estado]).toEqual([v.montoArtesano, v.incluidas.length, 'PENDIENTE_PAGO']);
    expect((await fila('SELECT count(*)::int n FROM comision WHERE liquidacion_id = $1 AND estado = $2', [l.id, 'LIQUIDADA'])).n).toBe(v.incluidas.length);
    expect((await fila(`SELECT count(*)::int n FROM bitacora_auditoria WHERE accion = 'LIQUIDAR' AND entidad_id = $1`, [l.id])).n).toBe(1);
    await api('admin', 'post', `/liquidaciones/${l.id}/pago`, { referenciaPago: 'TRANSF-9' }).expect(200);
    await api('admin', 'post', `/liquidaciones/${l.id}/pago`, { referenciaPago: 'TRANSF-10' }).expect(422);
  });
  it('cada artesano ve solo lo suyo', async () => {
    const { items } = (await api('elena', 'get', `/comisiones?artesanoId=${u(3, 1)}`).expect(200)).body;
    expect(new Set(items.map((c: { artesanoId: string }) => c.artesanoId))).toEqual(new Set([u(3, 3)]));
  });
});

describe('RN-05 y RN-12', () => {
  it('retirar el consentimiento despublica el contenido de la comunidad', async () => {
    const c = await fila('SELECT id FROM consentimiento WHERE comunidad_id = $1', [u(1, 1)]);
    const otro = await api('coordinador', 'post', '/consentimientos').field('vigenteDesde', '2026-01-01').field('vigenteHasta', '2099-01-01').attach('archivo', pdf, 'a.pdf').expect(201);
    const pendiente = (await fila(`SELECT id FROM consentimiento WHERE comunidad_id = $1 AND estado = 'PENDIENTE'`, [u(1, 1)])).id;
    expect(otro.status).toBe(201);
    await api('coordinador', 'post', `/consentimientos/${pendiente}/validar`).expect(200);
    await api('coordinador', 'post', `/consentimientos/${c.id}/retirar`, { motivo: 'Decisión de asamblea' }).expect(200);
    expect((await fila(`SELECT count(*)::int n FROM consentimiento WHERE comunidad_id = $1 AND estado = 'VIGENTE'`, [u(1, 1)])).n).toBe(0);
    await app.get(Notificaciones).enviarPendientes();
    const avisos = correo.enviados.filter((x) => x.asunto.startsWith('Contenido despublicado'));
    expect(avisos.map((x) => x.asunto)).toEqual(['Contenido despublicado: Infierno']);
    expect((await fila(`SELECT count(*)::int n FROM producto WHERE comunidad_id = $1 AND estado = 'PUBLICADO'`, [u(1, 1)])).n).toBe(0);
    await api(null, 'get', `/experiencias/${u(5, 1)}`).expect(404);
    expect((await fila(`SELECT count(*)::int n FROM producto WHERE comunidad_id = $1 AND estado = 'PUBLICADO'`, [u(1, 2)])).n).toBeGreaterThan(0);
  });
  it('la bitácora no se puede alterar', async () => {
    await expect(ds.query('DELETE FROM bitacora_auditoria')).rejects.toThrow(/inmutable/);
  });
});
