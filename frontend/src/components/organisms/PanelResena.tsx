import { useState } from 'react';
import { useResenaGuardar } from '../../hooks/compra';
import { T } from '../../i18n/textos';
import { Boton } from '../atoms/Boton';
import { Campo } from '../atoms/Campo';
import { Formulario } from '../molecules/Formulario';

/** Sirve para crear (origen con pedido o reserva) y para editar (id). */
export function PanelResena({ id = null, origen = {}, productos = [], inicial, onListo }: { id?: string | null; origen?: { pedidoId?: string; reservaId?: string }; productos?: { productoId?: string; nombre: string }[]; inicial?: { valoracion: number; comentario: string }; onListo(): void }) {
  const [valoracion, setValoracion] = useState(inicial?.valoracion ?? 0);
  const [comentario, setComentario] = useState(inicial?.comentario ?? '');
  const [productoId, setProductoId] = useState(productos[0]?.productoId);
  const guardar = useResenaGuardar();
  const enviar = async () => { const r = await guardar.ejecutar(id, { valoracion, comentario, ...(id ? {} : { ...origen, ...(productoId ? { productoId } : {}) }) }); if (r.ok) onListo(); };
  return (
    <Formulario onEnviar={enviar} error={guardar.error}>
      {!id && productoId && productos.length > 1 && <Campo etiqueta={T.resenas.sobre} name="productoId" value={productoId} onChange={(e) => setProductoId(e.target.value)} opciones={productos.map((p) => [p.productoId!, p.nombre])} />}
      <fieldset><legend className="font-semibold">{T.resenas.valoracion}</legend>
        <div className="flex">{[1, 2, 3, 4, 5].map((n) => <label key={n} className="grid size-12 cursor-pointer place-items-center rounded text-3xl text-terracota has-focus-visible:outline-3 has-focus-visible:outline-dorado"><input type="radio" name="valoracion" className="sr-only" checked={valoracion === n} onChange={() => setValoracion(n)} aria-label={T.resenas.de5(n)} /><span aria-hidden>{n <= valoracion ? '★' : '☆'}</span></label>)}</div>
      </fieldset>
      <Campo etiqueta={T.resenas.comentario} name="comentario" filas={4} maxLength={1000} value={comentario} onChange={(e) => setComentario(e.target.value)} error={guardar.error?.campos.comentario} ayuda={T.resenas.ayuda} />
      <Boton type="submit" ocupado={guardar.enCurso}>{id ? T.acciones.guardar : T.resenas.publicar}</Boton>
    </Formulario>
  );
}
