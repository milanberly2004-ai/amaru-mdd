import { useState } from 'react';
import { Boton } from '../../components/atoms/Boton';
import { Campo } from '../../components/atoms/Campo';
import { Estado } from '../../components/molecules/Estado';
import { Tabla } from '../../components/molecules/Tabla';
import { useTitulo } from '../../hooks/base';
import { useBitacoraConsultar } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import { fechaHora } from '../../services/formato';

const t = T.admin, k = T.catalogo;
const Json = ({ titulo, d }: { titulo: string; d: unknown }) => (d ? <p className="max-w-xs break-words text-sm"><b>{titulo}:</b> <code>{JSON.stringify(d)}</code></p> : null);
export function Bitacora() {
  useTitulo(t.bitacora);
  const [f, setF] = useState({ entidad: '', accion: '', pagina: '1' });
  const consulta = useBitacoraConsultar(new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString());
  const o = consulta.datos?.opciones;
  const lista = (v: string[] = []) => [['', T.acciones.todas], ...v.map((x) => [x, x])] as [string, string][];
  return (
    <><h1>{t.bitacora}</h1><div className="grid gap-4 sm:grid-cols-2"><Campo etiqueta={t.entidad} name="entidad" value={f.entidad} opciones={lista(o?.entidades)} onChange={(e) => setF({ ...f, entidad: e.target.value, pagina: '1' })} /><Campo etiqueta={t.accion} name="accion" value={f.accion} opciones={lista(o?.acciones)} onChange={(e) => setF({ ...f, accion: e.target.value, pagina: '1' })} /></div>
      <Estado consulta={consulta}>{(d) => d.items.length ? <div className="space-y-5"><Tabla titulo={t.bitacora} columnas={[t.fecha, t.usuario, t.accion, t.entidad, t.cambios]} filas={d.items.map((r) => ({ id: r.id, celdas: [fechaHora(r.creadoEn), r.usuario ?? t.sistema, r.accion, r.entidad, <div key="c"><Json titulo={t.antes} d={r.datosAntes} /><Json titulo={t.despues} d={r.datosDespues} /></div>] }))} />
        <nav aria-label={k.paginacion} className="flex items-center gap-4"><Boton variante="borde" disabled={f.pagina === '1'} onClick={() => setF({ ...f, pagina: String(+f.pagina - 1) })}>{k.anterior}</Boton><span>{k.pagina(+f.pagina, Math.max(1, Math.ceil(d.total / d.porPagina)))}</span><Boton variante="borde" disabled={+f.pagina * d.porPagina >= d.total} onClick={() => setF({ ...f, pagina: String(+f.pagina + 1) })}>{k.siguiente}</Boton></nav></div> : <p>{t.sinRegistros}</p>}</Estado></>
  );
}
