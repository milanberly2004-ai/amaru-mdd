import { Link } from 'react-router';
import { Insignia } from '../../components/atoms/Insignia';
import { Precio } from '../../components/atoms/Precio';
import { Estado } from '../../components/molecules/Estado';
import { useTitulo } from '../../hooks/base';
import { usePedidoListar } from '../../hooks/compra';
import { T } from '../../i18n/textos';
import { fecha } from '../../services/formato';

export function MisPedidos() {
  useTitulo(T.comprador.pedidos);
  return (
    <><h1>{T.comprador.pedidos}</h1>
      <Estado consulta={usePedidoListar()} vacio={T.pedido.vacio}>{(d) => <ul className="space-y-3">{d.map((p) => (
        <li key={p.id}><Link to={`/cuenta/pedidos/${p.id}`} className="grid gap-x-6 gap-y-1 rounded border border-arena bg-white p-5 hover:border-tinta-2 sm:grid-cols-[1fr_auto]"><span className="font-semibold">{p.detalles.map((x) => x.nombreProducto).join(', ')}</span><span className="sm:text-right"><Insignia estado={p.estado} /></span><span className="text-tinta-2">{p.codigo}, {fecha(p.creadoEn)}</span><Precio monto={p.total} className="sm:text-right" /></Link></li>))}</ul>}</Estado></>
  );
}
