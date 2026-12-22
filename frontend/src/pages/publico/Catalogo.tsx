import { useState } from 'react';
import { Boton } from '../../components/atoms/Boton';
import { Campo } from '../../components/atoms/Campo';
import { Icono } from '../../components/atoms/Icono';
import { Dialogo } from '../../components/molecules/Dialogo';
import { Estado } from '../../components/molecules/Estado';
import { TarjetaPublicacion } from '../../components/molecules/TarjetaPublicacion';
import { comoError, useTitulo } from '../../hooks/base';
import { useCatalogoFiltrar, useComunidadListar, useConfiguracionVer } from '../../hooks/catalogo';
import { ETIQUETAS, T } from '../../i18n/textos';
import type { Tarjeta, TipoPublicacion } from '../../services/tipos';
import { useAvisos } from '../../store/avisos';
import { useCarrito } from '../../store/carrito';
import { usePreferencias } from '../../store/preferencias';
import { useSesion } from '../../store/sesion';

export const Artesanias = () => <Catalogo tipo="productos" />;
export const Experiencias = () => <Catalogo tipo="experiencias" />;
const t = T.catalogo;

function Filtros({ tipo, f, comunidades }: { tipo: TipoPublicacion; f: ReturnType<typeof useCatalogoFiltrar>; comunidades: [string, string][] }) {
  const [precio, setPrecio] = useState({ precioMin: f.valor('precioMin'), precioMax: f.valor('precioMax') });
  const o = f.consulta.datos?.opciones;
  const lista = (k: string, etiqueta: string, valores: (readonly [string, string])[]) => <Campo etiqueta={etiqueta} name={k} value={f.valor(k)} onChange={(e) => f.cambiar({ [k]: e.target.value })} opciones={[['', k === 'material' ? T.acciones.todos : T.acciones.todas], ...valores]} />;
  const iguales = (v: string[] = []) => v.map((x) => [x, x] as const);
  return (
    <div className="space-y-5">
      {lista('comunidad', t.comunidad, comunidades)}
      {tipo === 'productos' && <Campo etiqueta={t.tipo} name="tipo" value={f.valor('tipo')} onChange={(e) => f.cambiar({ tipo: e.target.value })} opciones={[['', T.acciones.todos], ['FISICO', ETIQUETAS.FISICO], ['DIGITAL', ETIQUETAS.DIGITAL]]} />}
      {lista('categoria', t.categoria, iguales(o?.categorias))}{lista('tecnica', t.tecnica, iguales(o?.tecnicas))}{lista('material', t.material, iguales(o?.materiales))}
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); f.cambiar(precio); }}>
        <div className="grid grid-cols-2 items-end gap-3">{(['precioMin', 'precioMax'] as const).map((k) => <Campo key={k} etiqueta={t[k]} name={k} tipo="number" min={0} value={precio[k]} onChange={(e) => setPrecio({ ...precio, [k]: e.target.value })} />)}</div>
        <Boton type="submit" variante="borde" className="w-full">{t.aplicar}</Boton>
      </form>
      <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 accent-terracota" checked={!!f.valor('disponibles')} onChange={(e) => f.cambiar({ disponibles: e.target.checked ? 'true' : '' })} />{t.disponibles}</label>
    </div>
  );
}
function Catalogo({ tipo }: { tipo: TipoPublicacion }) {
  const titulo = tipo === 'productos' ? t.artesanias : T.nav.experiencias;
  useTitulo(titulo);
  const f = useCatalogoFiltrar(tipo);
  const comunidades = (useComunidadListar().datos ?? []).map((c) => [c.id, c.nombre] as [string, string]);
  const [panel, setPanel] = useState(false);
  const { poner, abrir, items } = useCarrito();
  const rol = useSesion((s) => s.usuario?.rol);
  const avisar = useAvisos((s) => s.mostrar);
  const cambio = useConfiguracionVer()?.tipoCambioUsd;
  const usd = usePreferencias((s) => s.usd);
  const agregar = async (p: Tarjeta) => {
    const ya = items.find((i) => i.productoId === p.id)?.cantidad ?? 0;
    try { await poner({ productoId: p.id, nombre: p.nombre, precio: p.precio, tipo: p.tipo!, stock: p.stock!, cantidad: 0, artesano: p.artesano.nombre, foto: p.fotos[0]?.url ?? null, disponible: true, importe: 0 }, p.tipo === 'DIGITAL' ? 1 : Math.min(ya + 1, p.stock!)); abrir(true); } catch (e) { avisar(comoError(e).message, 'error'); }
  };
  const texto = (k: string, v: string) => ({ q: t.busqueda(v), comunidad: comunidades.find(([id]) => id === v)?.[1] ?? t.comunidad, precioMin: t.desde(v), precioMax: t.hasta(v), disponibles: t.disponibles, tipo: ETIQUETAS[v] })[k] ?? v;
  const filtros = <Filtros key={f.activos.join()} tipo={tipo} f={f} comunidades={comunidades} />;
  return (
    <>
      <div className="rounded bg-selva px-6 py-10 text-white lg:px-10"><h1>{titulo}</h1><p className="mt-2 max-w-prose">{tipo === 'productos' ? t.artesaniasTexto : t.experienciasTexto}</p></div>
      <div className="mt-8 grid gap-10 lg:grid-cols-[15rem_1fr]">
        <aside aria-label={t.filtros} className="hidden lg:block">{filtros}</aside>
        <div className="min-w-0">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <p role="status" className="py-2 font-semibold">{f.consulta.datos && t.total(f.consulta.datos.total)}</p>
            <div className="flex items-end gap-3"><Boton variante="borde" className="lg:hidden" onClick={() => setPanel(true)}><Icono n="filtro" className="size-5" />{t.filtros}</Boton><div className="w-40"><Campo etiqueta={t.orden} name="orden" value={f.valor('orden')} onChange={(e) => f.cambiar({ orden: e.target.value })} opciones={t.ordenes} /></div></div>
          </div>
          {f.activos.length > 0 && <ul className="mb-6 flex flex-wrap gap-2">{f.activos.map(([k, v]) => <li key={k}><button type="button" onClick={() => f.cambiar({ [k]: '' })} aria-label={t.quitarFiltro(texto(k, v))} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-arena px-3 text-base hover:bg-dorado/40">{texto(k, v)}<Icono n="cerrar" className="size-4" /></button></li>)}<li><Boton variante="texto" className="min-h-9! py-0!" onClick={f.limpiar}>{t.limpiar}</Boton></li></ul>}
          <Estado consulta={f.consulta}>{(d) => d.items.length ? (
            <>
              <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">{d.items.map((p) => <TarjetaPublicacion key={p.id} p={p} tipo={tipo} tipoCambio={usd ? cambio : undefined} accion={tipo === 'productos' && (!rol || rol === 'COMPRADOR') ? <Boton variante="borde" className="w-full px-2!" disabled={p.tipo === 'FISICO' && !p.stock} onClick={() => agregar(p)} aria-label={`${T.ficha.agregar}: ${p.nombre}`}>{T.ficha.agregar}</Boton> : undefined} />)}</div>
              {d.total > d.porPagina && <nav aria-label={t.paginacion} className="mt-10 flex items-center justify-center gap-4"><Boton variante="borde" disabled={d.pagina <= 1} onClick={() => f.cambiar({ pagina: String(d.pagina - 1) })}>{t.anterior}</Boton><span>{t.pagina(d.pagina, Math.ceil(d.total / d.porPagina))}</span><Boton variante="borde" disabled={d.pagina * d.porPagina >= d.total} onClick={() => f.cambiar({ pagina: String(d.pagina + 1) })}>{t.siguiente}</Boton></nav>}
            </>
          ) : <div className="space-y-4 py-10"><p>{t.vacio}</p><Boton variante="borde" onClick={f.limpiar}>{t.limpiar}</Boton></div>}</Estado>
        </div>
      </div>
      <Dialogo titulo={t.filtros} abierto={panel} onCerrar={() => setPanel(false)} lateral="izquierda">{filtros}<Boton className="mt-6" onClick={() => setPanel(false)}>{t.verResultados}</Boton></Dialogo>
    </>
  );
}
