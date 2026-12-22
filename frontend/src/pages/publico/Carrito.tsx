import { Link } from 'react-router';
import { claseBoton } from '../../components/atoms/Boton';
import { Precio } from '../../components/atoms/Precio';
import { Nota } from '../../components/molecules/Nota';
import { LineaCarrito } from '../../components/organisms/LineaCarrito';
import { useAccion, useTitulo } from '../../hooks/base';
import { T } from '../../i18n/textos';
import { useCarrito } from '../../store/carrito';

const t = T.carrito;
export function Carrito() {
  useTitulo(t.titulo);
  const { items, subtotal, poner } = useCarrito();
  const cambiar = useAccion(poner);
  if (!items.length) return <div className="space-y-5 py-10"><h1>{t.titulo}</h1><p>{t.vacio}</p><Link to="/artesanias" className={claseBoton()}>{t.explorar}</Link></div>;
  return (
    <div className="grid gap-10 py-4 lg:grid-cols-[2fr_1fr]">
      <div><h1>{t.titulo}</h1>{cambiar.error && <div className="mt-4"><Nota tono="error" titulo={cambiar.error.message} /></div>}<ul className="mt-4">{items.map((i) => <LineaCarrito key={i.productoId} i={i} ocupado={cambiar.enCurso} onCantidad={(n) => cambiar.ejecutar(i, n)} />)}</ul></div>
      <div className="space-y-4 self-start rounded bg-arena/60 p-6"><p className="flex justify-between text-xl">{t.subtotal} <Precio monto={subtotal} /></p><p>{t.nota}</p><Link to="/checkout" className={claseBoton('primario', 'w-full')}>{t.pagar}</Link></div>
    </div>
  );
}
