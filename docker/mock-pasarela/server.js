// Simulador de pasarela de pago. Sin dependencias. No procesa dinero ni pide datos de tarjeta.
// Escenarios: exito | rechazo | timeout. Se eligen en la página de pago o con ?escenario=
const http = require('http');
const { createHmac, randomUUID, timingSafeEqual } = require('crypto');

const PUERTO = Number(process.env.PUERTO || 4001);
const PUBLICA = process.env.URL_PUBLICA || `http://localhost:${PUERTO}`;
const CALLBACK = process.env.URL_CALLBACK || 'http://localhost:3000/api/v1/pagos/callback';
const SECRETO = process.env.PASARELA_SECRETO || 'solo-desarrollo-PASARELA_SECRETO';
const DEMORA_TIMEOUT = Number(process.env.SEGUNDOS_TIMEOUT || 15) * 1000;
const ESCENARIOS = ['exito', 'rechazo', 'timeout'];

const cobros = new Map(); // referencia -> cobro
const reembolsos = new Map(); // idempotencyKey -> transaccionId
const firmar = (t) => createHmac('sha256', SECRETO).update(t).digest('hex');
const firmaOk = (t, f) => { const a = Buffer.from(firmar(t)), b = Buffer.from(f || ''); return a.length === b.length && timingSafeEqual(a, b); };
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const json = (res, estado, d) => res.writeHead(estado, { 'content-type': 'application/json' }).end(JSON.stringify(d));

const estadoDe = (c) => (c.estado === 'PROCESANDO' && Date.now() >= c.listoEn ? (c.estado = 'AUTORIZADO') : c.estado);
const vista = (c) => {
  const estado = estadoDe(c);
  return { estado: ['AUTORIZADO', 'RECHAZADO'].includes(estado) ? estado : 'PENDIENTE', transaccionId: estado === 'AUTORIZADO' ? c.transaccionId : undefined, monto: c.monto, motivo: c.motivo };
};
async function notificar(c) {
  const cuerpo = JSON.stringify({ eventoId: c.eventoId, referencia: c.referencia, ...vista(c) });
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(CALLBACK, { method: 'POST', body: cuerpo, headers: { 'content-type': 'application/json', 'x-firma': firmar(cuerpo) }, signal: AbortSignal.timeout(8000) });
      if (r.ok) return;
    } catch { /* se reintenta */ }
    await new Promise((r) => setTimeout(r, 500 * 2 ** i));
  }
  console.error('No se pudo notificar', c.referencia);
}
const pagina = (c) => `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Simulador de pago</title>
<style>body{font:16px/1.5 system-ui;background:#eef1f4;color:#1c2733;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#fff;padding:2rem;border-radius:12px;max-width:24rem;width:calc(100% - 6rem)}
h1{font-size:1.2rem;margin:0}strong{font-size:2rem;display:block;margin:.5rem 0 1rem}button{display:block;width:100%;padding:.8rem;margin:.6rem 0;border:1px solid #1f5fa8;border-radius:8px;font:inherit;background:#fff;color:#1f5fa8;cursor:pointer}
button:first-of-type{background:#1f5fa8;color:#fff}small{color:#52606d}</style><main><h1>Simulador de pasarela</h1><small>Entorno de prueba: no se cobra dinero ni se piden datos de tarjeta.</small>
<p>${esc(c.descripcion)}<strong>S/ ${c.monto.toFixed(2)}</strong></p><form method="post"><button name="escenario" value="exito">Pagar</button><button name="escenario" value="rechazo">Simular rechazo</button>
<button name="escenario" value="timeout">Simular falta de respuesta</button></form></main></html>`;

async function resolver(c, escenario, res) {
  if (c.estado === 'ABIERTO') {
    c.eventoId = randomUUID();
    c.transaccionId = `TX-${randomUUID()}`;
    if (escenario === 'rechazo') { c.estado = 'RECHAZADO'; c.motivo = 'Fondos insuficientes (simulado).'; }
    else if (escenario === 'timeout') { c.estado = 'PROCESANDO'; c.listoEn = Date.now() + DEMORA_TIMEOUT; } // cobra, pero nunca avisa
    else c.estado = 'AUTORIZADO';
    if (escenario !== 'timeout') await notificar(c);
  }
  res.writeHead(303, { location: c.urlRetorno }).end();
}

http.createServer((req, res) => {
  let cuerpo = '';
  req.on('data', (d) => { cuerpo += d; if (cuerpo.length > 1e5) req.destroy(); });
  req.on('end', async () => {
    try {
      const url = new URL(req.url, PUBLICA);
      const [, recurso, id] = url.pathname.split('/');
      if (recurso === 'salud') return json(res, 200, { estado: 'ok' });
      if (recurso === 'pagar') {
        const c = [...cobros.values()].find((x) => x.sesion === id);
        if (!c) return res.writeHead(404).end('Cobro no encontrado');
        const pedido = req.method === 'POST' ? new URLSearchParams(cuerpo).get('escenario') : url.searchParams.get('escenario');
        if (ESCENARIOS.includes(pedido) || c.estado !== 'ABIERTO') return await resolver(c, pedido, res);
        return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(pagina(c));
      }
      if (!firmaOk(cuerpo || url.pathname, req.headers['x-firma'])) return json(res, 401, { mensaje: 'Firma inválida' });
      if (recurso === 'cobros' && req.method === 'POST') {
        const d = JSON.parse(cuerpo);
        if (!cobros.has(d.referencia)) cobros.set(d.referencia, { ...d, estado: 'ABIERTO', sesion: randomUUID() });
        return json(res, 200, { urlPago: `${PUBLICA}/pagar/${cobros.get(d.referencia).sesion}` });
      }
      if (recurso === 'cobros') return cobros.has(id) ? json(res, 200, vista(cobros.get(id))) : json(res, 200, { estado: 'RECHAZADO', motivo: 'La pasarela no recibió el cobro.' });
      if (recurso === 'reembolsos') {
        const { idempotencyKey } = JSON.parse(cuerpo);
        if (!reembolsos.has(idempotencyKey)) reembolsos.set(idempotencyKey, `RF-${randomUUID()}`);
        return json(res, 200, { transaccionId: reembolsos.get(idempotencyKey) });
      }
      return json(res, 404, { mensaje: 'No existe' });
    } catch (e) { console.error(e); if (!res.headersSent) json(res, 500, { mensaje: 'Error del simulador' }); }
  });
}).listen(PUERTO, () => console.log(`Simulador de pasarela en ${PUBLICA}`));
