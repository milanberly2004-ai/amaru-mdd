// Simulador de operador logístico. Sin dependencias.
// Escenario al crear envíos: exito | rechazo | timeout. Se cambia en el panel o con ?escenario=
const http = require('http');
const zlib = require('zlib');
const { createHmac, randomInt, timingSafeEqual } = require('crypto');

const PUERTO = Number(process.env.PUERTO || 4002);
const CALLBACK = process.env.URL_CALLBACK || 'http://localhost:3000/api/v1/envios/callback';
const SECRETO = process.env.LOGISTICA_SECRETO || 'solo-desarrollo-LOGISTICA_SECRETO';
const ESCENARIOS = ['exito', 'rechazo', 'timeout'];
let escenario = ESCENARIOS.includes(process.env.ESCENARIO) ? process.env.ESCENARIO : 'exito';

const envios = new Map([['SIM-SEMILLA-0001', { codigo: 'SIM-SEMILLA-0001', referencia: 'semilla', descripcion: 'Pedido de los datos semilla', estado: 'ENVIADO', detalle: 'En camino.' }]]);
const firmar = (t) => createHmac('sha256', SECRETO).update(t).digest('hex');
const firmaOk = (t, f) => { const a = Buffer.from(firmar(t)), b = Buffer.from(f || ''); return a.length === b.length && timingSafeEqual(a, b); };
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const json = (res, estado, d) => res.writeHead(estado, { 'content-type': 'application/json' }).end(JSON.stringify(d));

/** PNG con un trazo que imita una firma: es la evidencia simulada. */
function firmaPng() {
  const w = 320, h = 120, px = Buffer.alloc(w * h, 255);
  for (let t = 0; t < 1; t += 0.0004) {
    const x = Math.round(20 + t * 280), y = Math.round(60 + Math.sin(t * 26) * 34 * (1 - t) + Math.sin(t * 9) * 12);
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) px[(y + b) * w + x + a] = 30;
  }
  const tabla = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = (b) => { let c = ~0; for (const x of b) c = tabla[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const trozo = (tipo, datos) => { const c = Buffer.concat([Buffer.from(tipo), datos]); const l = Buffer.alloc(4), k = Buffer.alloc(4); l.writeUInt32BE(datos.length); k.writeUInt32BE(crc(c)); return Buffer.concat([l, c, k]); };
  const cab = Buffer.alloc(13); cab.writeUInt32BE(w, 0); cab.writeUInt32BE(h, 4); cab[8] = 8;
  const filas = Buffer.concat(Array.from({ length: h }, (_, y) => Buffer.concat([Buffer.from([0]), px.subarray(y * w, (y + 1) * w)])));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), trozo('IHDR', cab), trozo('IDAT', zlib.deflateSync(filas)), trozo('IEND', Buffer.alloc(0))]);
}
const vista = (e) => ({ codigo: e.codigo, estado: e.estado, detalle: e.detalle, evidencia: e.evidencia });
async function notificar(e) {
  const cuerpo = JSON.stringify(vista(e));
  try {
    const r = await fetch(CALLBACK, { method: 'POST', body: cuerpo, headers: { 'content-type': 'application/json', 'x-firma': firmar(cuerpo) }, signal: AbortSignal.timeout(8000) });
    return r.ok ? 'AMARU recibió el aviso.' : `AMARU respondió ${r.status}.`;
  } catch { return 'No se pudo avisar a AMARU.'; }
}
const panel = (aviso) => `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Simulador logístico</title>
<style>body{font:16px/1.5 system-ui;margin:2rem auto;max-width:60rem;padding:0 1rem;color:#1c2733}td,th{text-align:left;padding:.5rem;border-bottom:1px solid #ccc}button{font:inherit;padding:.3rem .7rem;cursor:pointer}form{display:inline}.t{overflow-x:auto}</style>
<h1>Simulador de operador logístico</h1>${aviso ? `<p role="status"><b>${esc(aviso)}</b></p>` : ''}
<form method="post" action="/escenario"><label>Al recibir nuevos envíos: <select name="escenario">${ESCENARIOS.map((x) => `<option ${x === escenario ? 'selected' : ''}>${x}</option>`).join('')}</select></label> <button>Aplicar</button></form>
<div class="t"><table><tr><th>Guía</th><th>Descripción</th><th>Estado</th><th></th></tr>${[...envios.values()].reverse().map((e) => `<tr><td>${esc(e.codigo)}</td><td>${esc(e.descripcion)}</td><td>${e.estado}<br><small>${esc(e.detalle)}</small></td><td>
${e.estado === 'ENTREGADO' ? '' : `<form method="post" action="/panel/${e.codigo}"><button name="accion" value="entregar">Entregar</button> <button name="accion" value="incidencia">Destinatario ausente</button></form>`}</td></tr>`).join('')}</table></div></html>`;

http.createServer((req, res) => {
  let cuerpo = '';
  req.on('data', (d) => { cuerpo += d; if (cuerpo.length > 1e5) req.destroy(); });
  req.on('end', async () => {
    try {
      const url = new URL(req.url, 'http://x');
      const [, recurso, id] = url.pathname.split('/').map(decodeURIComponent);
      const html = (aviso) => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(panel(aviso));
      if (recurso === 'salud') return json(res, 200, { estado: 'ok' });
      if (!recurso) return html();
      if (recurso === 'escenario') {
        const n = new URLSearchParams(cuerpo).get('escenario') || url.searchParams.get('escenario');
        if (ESCENARIOS.includes(n)) escenario = n;
        return html(`Escenario activo: ${escenario}`);
      }
      if (recurso === 'panel' && req.method === 'POST') {
        const e = envios.get(id);
        if (!e) return html('Guía no encontrada.');
        if (new URLSearchParams(cuerpo).get('accion') === 'entregar') Object.assign(e, { estado: 'ENTREGADO', detalle: 'Entregado al destinatario.', evidencia: { tipo: 'FIRMA', mime: 'image/png', base64: firmaPng().toString('base64'), recibidoPor: 'Destinatario (simulado)' } });
        else Object.assign(e, { estado: 'INCIDENCIA', detalle: 'Destinatario ausente. Habrá un nuevo intento.' });
        return html(await notificar(e));
      }
      if (!firmaOk(cuerpo || url.pathname, req.headers['x-firma'])) return json(res, 401, { mensaje: 'Firma inválida' });
      if (recurso === 'envios' && req.method === 'POST') {
        const d = JSON.parse(cuerpo);
        const previo = [...envios.values()].find((e) => e.referencia === d.referencia);
        if (previo) return json(res, 200, { operador: 'Operador simulado', codigo: previo.codigo });
        if (escenario === 'rechazo') return json(res, 422, { mensaje: 'Sin capacidad en la ruta (simulado).' });
        if (escenario === 'timeout') return; // no responde: AMARU corta la espera
        const codigo = `SIM-${Date.now().toString(36).toUpperCase()}-${randomInt(1000, 9999)}`;
        envios.set(codigo, { codigo, referencia: d.referencia, descripcion: d.descripcion, estado: 'ENVIADO', detalle: 'En camino.' });
        return json(res, 200, { operador: 'Operador simulado', codigo });
      }
      if (recurso === 'envios') return envios.has(id) ? json(res, 200, vista(envios.get(id))) : json(res, 404, { mensaje: 'Guía no encontrada' });
      return json(res, 404, { mensaje: 'No existe' });
    } catch (e) { console.error(e); if (!res.headersSent) json(res, 500, { mensaje: 'Error del simulador' }); }
  });
}).listen(PUERTO, () => console.log(`Simulador logístico en el puerto ${PUERTO}`));
