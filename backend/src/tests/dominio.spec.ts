import { CupoFecha, Experiencia, Producto } from '../domain/catalogo';
import { Comision, Liquidacion, calcularComision } from '../domain/comision';
import { Artesano, Consentimiento } from '../domain/comunidad';
import { ErrorDominio } from '../domain/errores';
import { Pago } from '../domain/pago';
import { DetallePedido, Envio, Pedido } from '../domain/pedido';
import { exigirComprador, porcentajeReembolso, sumarDiasHabiles } from '../domain/reglas';
import { Resena } from '../domain/resena';
import { Reserva } from '../domain/reserva';

const crear = <T extends object>(C: new () => T, d: Partial<T>) => Object.assign(new C(), d);
const error = (f: () => unknown): ErrorDominio => {
  try { f(); } catch (e) { return e as ErrorDominio; }
  throw new Error('se esperaba un error de dominio');
};
const politica = { horasTotal: 48, horasParcial: 24, porcentajeParcial: 50 };
const vigente = crear(Consentimiento, { estado: 'VIGENTE', vigenteDesde: '2020-01-01', vigenteHasta: '2999-01-01' });
const artesano = crear(Artesano, { id: 'a1', estado: 'VERIFICADO', comunidadId: 'c1' });
const producto = (d: Partial<Producto> = {}) => crear(Producto, {
  id: 'p1', tipo: 'FISICO', nombre: 'Collar', descripcion: 'Semillas', comunidadId: 'c1', material: 'Huayruro',
  tecnica: 'Ensartado', precio: 45.5, stock: 3, estado: 'BORRADOR', ...d,
});
const ctx = { artesano, consentimiento: vigente, totalFotos: 3 };
const pago = (d: Partial<Pago> = {}) => crear(Pago, { estado: 'AUTORIZADO', transaccionId: 't1', pedidoId: 'o1', monto: 101, ...d });
const pedido = () => {
  const p = crear(Pedido, {
    id: 'o1', estado: 'PENDIENTE_PAGO', costoEnvio: 10,
    detalles: [crear(DetallePedido, { artesanoId: 'a1', precioUnitario: 45.5, cantidad: 2 })],
  });
  p.calcularTotal();
  return p;
};
const cupo = (horas: number, d: Partial<CupoFecha> = {}) => {
  const lima = new Date(Date.now() + horas * 3.6e6 - 5 * 3.6e6).toISOString();
  return crear(CupoFecha, { fecha: lima.slice(0, 10), horaInicio: lima.slice(11, 16), cuposTotales: 6, cuposLibres: 4, habilitado: true, ...d });
};
const reserva = (d: Partial<Reserva> = {}) =>
  crear(Reserva, { id: 'r1', estado: 'CONFIRMADA', participantes: 2, total: 240, politicaCancelacion: politica, ...d });

describe('RN-01 artesano verificado', () => {
  it('bloquea al no verificado', () => {
    expect(error(() => producto().enviarARevision({ ...ctx, artesano: { estado: 'PENDIENTE', comunidadId: 'c1' } })).extra.regla).toBe('RN-01');
  });
  it('exige la constancia comunal para verificar', () => {
    const a = crear(Artesano, { estado: 'PENDIENTE' });
    expect(error(() => a.verificar('adm', [])).codigo).toBe('FALTA_CONSTANCIA');
    a.verificar('adm', [{ tipo: 'CONSTANCIA_COMUNAL' } as never]);
    expect(a.estado).toBe('VERIFICADO');
  });
});
describe('RN-02 solo compradores', () => {
  it('rechaza visitantes y otros roles', () => {
    expect(error(() => exigirComprador(undefined)).extra.regla).toBe('RN-02');
    expect(error(() => exigirComprador('ARTESANO')).extra.regla).toBe('RN-02');
    expect(() => exigirComprador('COMPRADOR')).not.toThrow();
  });
});
describe('RN-03 comunidad, material y técnica', () => {
  it.each(['comunidadId', 'material', 'tecnica'] as const)('exige %s', (campo) => {
    const e = error(() => producto({ [campo]: null }).enviarARevision(ctx));
    expect(e.extra.regla).toBe('RN-03');
    expect(e.extra.campos).toHaveProperty(campo);
  });
  it('exige tres fotos y la comunidad propia', () => {
    expect(error(() => producto().enviarARevision({ ...ctx, totalFotos: 2 })).extra.campos).toHaveProperty('fotos');
    expect(error(() => producto({ comunidadId: 'c2' }).enviarARevision(ctx)).codigo).toBe('COMUNIDAD_AJENA');
  });
  it('acepta una ficha completa', () => {
    const p = producto();
    expect(p.esPublicable(ctx)).toBe(true);
    p.enviarARevision(ctx);
    expect(p.estado).toBe('PENDIENTE_APROBACION');
    p.aprobar(ctx);
    expect(p.estado).toBe('PUBLICADO');
  });
});
describe('RN-04 comisión', () => {
  it('se calcula sobre el subtotal, sin envío', () => {
    const p = pedido();
    expect(p.total).toBe(101);
    const c = crear(Comision, { base: p.baseDe('a1'), tasa: 0.1 });
    expect(c.calcular()).toBe(9.1);
    expect(c.netoArtesano).toBe(81.9);
  });
  it('redondea a céntimos y siempre suma la base', () => {
    for (const b of [0.05, 1.15, 33.33, 99.99, 1234.56]) {
      const c = calcularComision(b, 0.1);
      expect(Math.round((c.monto + c.netoArtesano) * 100)).toBe(Math.round(b * 100));
    }
  });
});
describe('RN-05 consentimiento comunitario', () => {
  it.each([
    ['inexistente', null],
    ['vencido', crear(Consentimiento, { estado: 'VIGENTE', vigenteDesde: '2020-01-01', vigenteHasta: '2020-12-31' })],
    ['retirado', crear(Consentimiento, { estado: 'RETIRADO', vigenteDesde: '2020-01-01', vigenteHasta: '2999-01-01' })],
  ])('no aprueba con consentimiento %s', (_n, consentimiento) => {
    expect(error(() => producto({ estado: 'PENDIENTE_APROBACION' }).aprobar({ ...ctx, consentimiento })).extra.regla).toBe('RN-05');
  });
});
describe('RN-06 aforo', () => {
  it('no permite superar los cupos libres', () => {
    const c = cupo(72);
    expect(error(() => c.bloquear(5)).codigo).toBe('CUPO_INSUFICIENTE');
    c.bloquear(4);
    expect(c.cupoDisponible()).toBe(0);
  });
  it('no ofrece fechas pasadas ni cupos sobre el aforo', () => {
    expect(cupo(-1).cupoDisponible()).toBe(0);
    expect(error(() => cupo(72).redefinir(9, 8)).codigo).toBe('SUPERA_AFORO');
    expect(error(() => cupo(72).redefinir(1, 8)).codigo).toBe('CUPOS_OCUPADOS');
  });
});
describe('RN-07 cancelación', () => {
  it.each([[72, 100], [48.01, 100], [48, 50], [24, 50], [23.99, 0], [1, 0]])('a %d h devuelve %d %%', (h, p) => {
    expect(porcentajeReembolso(h, politica)).toBe(p);
  });
  it('cancelar() devuelve el importe y libera cupos', () => {
    const c = cupo(36);
    expect(reserva().cancelar(c, 'COMPRADOR')).toBe(120);
    expect(c.cuposLibres).toBe(6);
  });
  it('si cancela la comunidad, el reembolso es total', () => {
    expect(reserva().cancelar(cupo(2), 'COMUNIDAD')).toBe(240);
  });
  it('sin pago no hay reembolso ni cupos que liberar', () => {
    const c = cupo(72);
    expect(reserva({ estado: 'PENDIENTE_PAGO' }).cancelar(c, 'COMPRADOR')).toBe(0);
    expect(c.cuposLibres).toBe(4);
  });
});
describe('RN-08 pago autorizado', () => {
  it.each([
    ['rechazado', { estado: 'RECHAZADO' as const }], ['de otro pedido', { pedidoId: 'x' }],
    ['por otro importe', { monto: 1 }], ['sin transacción', { transaccionId: null }],
  ])('no confirma con un pago %s', (_n, d) => {
    const p = pedido();
    expect(error(() => p.confirmarPago(pago(d))).extra.regla).toBe('RN-08');
    expect(p.estado).toBe('PENDIENTE_PAGO');
  });
  it('confirma el pedido y la reserva', () => {
    const p = pedido();
    p.confirmarPago(pago());
    expect(p.estado).toBe('PAGADO');
    const r = reserva({ estado: 'PENDIENTE_PAGO' });
    r.confirmarPago(pago({ pedidoId: null, reservaId: 'r1', monto: 240 }));
    expect(r.estado).toBe('CONFIRMADA');
  });
  it('el stock nunca queda negativo', () => {
    const p = producto({ stock: 1 });
    expect(error(() => p.descontarStock(2)).codigo).toBe('STOCK_INSUFICIENTE');
    p.descontarStock(1);
    expect(p.stock).toBe(0);
  });
});
describe('RN-09 cinco días hábiles', () => {
  it('salta fines de semana y feriados', () => {
    // miércoles 23/12/2026; feriado el viernes 25
    const desde = new Date('2026-12-23T15:00:00Z');
    expect(sumarDiasHabiles(desde, 5, new Set())).toBe('2026-12-30');
    expect(sumarDiasHabiles(desde, 5, new Set(['2026-12-25']))).toBe('2026-12-31');
  });
  it('usa el día de Lima, no el UTC', () => {
    expect(sumarDiasHabiles(new Date('2026-12-22T03:00:00Z'), 1, new Set())).toBe('2026-12-22');
  });
  it('detecta el plazo vencido', () => {
    const e = crear(Envio, { estado: 'PENDIENTE_PREPARACION', fechaLimite: '2026-12-30' });
    expect(e.estaVencido('2026-12-30')).toBe(false);
    expect(e.estaVencido('2026-12-31')).toBe(true);
  });
});
describe('RN-10 reseñas', () => {
  it('solo operaciones completadas y una vez', () => {
    expect(error(() => Resena.exigirElegible('PAGADO', false)).codigo).toBe('OPERACION_NO_COMPLETADA');
    expect(error(() => Resena.exigirElegible('ENTREGADO', true)).codigo).toBe('RESENA_DUPLICADA');
    expect(() => Resena.exigirElegible('REALIZADA', false)).not.toThrow();
  });
  it('valida el rango y modera los enlaces', () => {
    const r = new Resena();
    expect(error(() => r.escribir(6, 'Muy buena pieza')).extra.campos).toHaveProperty('valoracion');
    r.escribir(5, 'Visita https://spam.example ahora');
    expect(r.estado).toBe('PENDIENTE_MODERACION');
    r.escribir(5, 'Una pieza preciosa');
    expect(r.estado).toBe('PUBLICADA');
  });
  it('es editable durante 30 días', () => {
    expect(crear(Resena, { creadoEn: new Date(Date.now() - 29 * 864e5) }).esEditable(30)).toBe(true);
    expect(crear(Resena, { creadoEn: new Date(Date.now() - 31 * 864e5) }).esEditable(30)).toBe(false);
  });
});
describe('RN-11 liquidación', () => {
  const comision = (d: Partial<Comision> = {}) => {
    const c = crear(Comision, { artesanoId: 'a1', base: 100, tasa: 0.1, estado: 'PENDIENTE', ...d });
    c.calcular();
    return c;
  };
  it('excluye operaciones sin entrega confirmada', () => {
    expect(comision().esLiquidable()).toBe(false);
    expect(error(() => crear(Liquidacion, { artesanoId: 'a1' }).ejecutar([comision()])).extra.regla).toBe('RN-11');
    expect(error(() => crear(Liquidacion, { artesanoId: 'a1' }).ejecutar([])).codigo).toBe('NADA_QUE_LIQUIDAR');
  });
  it('consolida las elegibles', () => {
    const c = comision();
    c.habilitar();
    const l = crear(Liquidacion, { artesanoId: 'a1' });
    l.ejecutar([c]);
    expect([l.montoBruto, l.montoComision, l.montoArtesano]).toEqual([100, 10, 90]);
  });
  it('la entrega exige evidencia y la experiencia, haber ocurrido', () => {
    const e = crear(Envio, { modalidad: 'ENVIO', estado: 'ENVIADO' });
    expect(error(() => e.entregar({ tipo: 'FOTO', url: '' })).codigo).toBe('SIN_EVIDENCIA');
    expect(error(() => reserva().marcarRealizada(cupo(5))).codigo).toBe('EXPERIENCIA_FUTURA');
  });
  it('el pedido se entrega cuando llegan todos los envíos', () => {
    const p = crear(Pedido, { estado: 'PAGADO' });
    const [a, b] = [crear(Envio, { estado: 'ENTREGADO' }), crear(Envio, { estado: 'ENVIADO' })];
    p.actualizarSegunEnvios([a, b]);
    expect(p.estado).toBe('ENVIADO');
    b.estado = 'ENTREGADO';
    p.actualizarSegunEnvios([a, b]);
    expect(p.estado).toBe('ENTREGADO');
  });
});
it('Experiencia.esEditable() protege las reservas vivas', () => {
  expect(new Experiencia().esEditable(0)).toBe(true);
  expect(new Experiencia().esEditable(1)).toBe(false);
});
describe('RN-12 bitácora', () => {
  it('escribe con la misma transacción y propaga el fallo', async () => {
    const { Bitacora } = await import('../modules/soporte.service');
    const insert = jest.fn().mockResolvedValue(undefined);
    await new Bitacora().registrar({ insert } as never, { id: 'adm', ip: '::1' } as never, 'APROBAR', 'producto', 'p1', { estado: 'A' }, { estado: 'B' });
    expect(insert.mock.calls[0][1]).toMatchObject({ usuarioId: 'adm', accion: 'APROBAR', entidadId: 'p1', datosAntes: { estado: 'A' }, datosDespues: { estado: 'B' } });
    insert.mockRejectedValue(new Error('sin espacio'));
    await expect(new Bitacora().registrar({ insert } as never, null, 'X', 'y', null)).rejects.toThrow('sin espacio');
  });
});
