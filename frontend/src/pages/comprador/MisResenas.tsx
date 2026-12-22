import { useState } from 'react';
import { Boton } from '../../components/atoms/Boton';
import { Estrellas } from '../../components/atoms/Estrellas';
import { Dialogo } from '../../components/molecules/Dialogo';
import { Estado } from '../../components/molecules/Estado';
import { PanelResena } from '../../components/organisms/PanelResena';
import { useTitulo } from '../../hooks/base';
import { useResenaElegibles, useResenaMias } from '../../hooks/compra';
import { T } from '../../i18n/textos';
import type { Elegible, ResenaModerable } from '../../services/tipos';
import { useAvisos } from '../../store/avisos';

const t = T.resenas;
export function MisResenas() {
  useTitulo(T.comprador.resenas);
  const elegibles = useResenaElegibles(), mias = useResenaMias();
  const avisar = useAvisos((s) => s.mostrar);
  const [nueva, setNueva] = useState<Elegible | null>(null);
  const [editar, setEditar] = useState<ResenaModerable | null>(null);
  const listo = (m: string) => { setNueva(null); setEditar(null); avisar(m); elegibles.recargar(); mias.recargar(); };
  return (
    <><h1>{T.comprador.resenas}</h1>
      <section><h2 className="mb-3 text-2xl!">{t.pendientes}</h2><Estado consulta={elegibles} vacio={t.ninguna}>{(d) => <ul className="space-y-3">{d.map((e) => <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 rounded border border-arena bg-white p-4"><span><span className="block font-semibold">{e.productos.map((p) => p.nombre).join(', ')}</span>{e.codigo}</span><Boton onClick={() => setNueva(e)}>{T.pedido.opinar}</Boton></li>)}</ul>}</Estado></section>
      <section><h2 className="mb-3 text-2xl!">{t.escritas}</h2><Estado consulta={mias} vacio={t.noEscritas}>{(d) => <ul className="space-y-3">{d.map((r) => <li key={r.id} className="rounded border border-arena bg-white p-4"><p className="font-semibold">{r.sobre}</p><Estrellas valor={r.valoracion} /><p className="break-words">{r.comentario}</p><Boton variante="texto" onClick={() => setEditar(r)}>{T.acciones.editar}</Boton></li>)}</ul>}</Estado><p className="mt-3 text-tinta-2">{t.editable}</p></section>
      <Dialogo titulo={T.pedido.opinar} abierto={!!nueva || !!editar} onCerrar={() => { setNueva(null); setEditar(null); }}>
        {nueva && <PanelResena origen={nueva.tipo === 'PEDIDO' ? { pedidoId: nueva.id } : { reservaId: nueva.id }} productos={nueva.productos} onListo={() => listo(t.gracias)} />}
        {editar && <PanelResena id={editar.id} inicial={editar} onListo={() => listo(t.actualizada)} />}
      </Dialogo></>
  );
}
