import { Link } from 'react-router';
import { T } from '../../i18n/textos';
import { maximo } from '../../services/carrito';
import type { ItemCarrito } from '../../services/tipos';
import { Precio } from '../atoms/Precio';
import { Cantidad } from '../molecules/Cantidad';

export function LineaCarrito({ i, onCantidad, ocupado }: { i: ItemCarrito; onCantidad(n: number): void; ocupado?: boolean }) {
  return (
    <li className="flex gap-4 border-b border-arena py-4">
      {i.foto && <img src={i.foto} alt="" className="h-24 w-20 shrink-0 rounded object-cover" />}
      <div className="min-w-0 flex-1">
        <p className="font-semibold"><Link to={`/artesanias/${i.productoId}`} className="underline-offset-4 hover:underline">{i.nombre}</Link></p>
        <p className="text-base text-tinta-2">{i.artesano}</p>
        {!i.disponible && <p className="font-semibold text-error">{T.carrito.noDisponible(i.stock)}</p>}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <Cantidad etiqueta={T.carrito.cantidadDe(i.nombre)} valor={i.cantidad} max={maximo(i)} onCambio={onCantidad} ocupado={ocupado} />
          <Precio monto={i.importe} />
        </div>
        <button type="button" disabled={ocupado} onClick={() => onCantidad(0)} aria-label={T.carrito.quitarPieza(i.nombre)} className="mt-1 min-h-9 text-base underline underline-offset-4">{T.acciones.quitar}</button>
      </div>
    </li>
  );
}
