import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Boton } from '../../components/atoms/Boton';
import { Datos } from '../../components/molecules/Datos';
import { Cantidad } from '../../components/molecules/Cantidad';
import { Estado } from '../../components/molecules/Estado';
import { Nota } from '../../components/molecules/Nota';
import { FichaBase } from '../../components/organisms/FichaBase';
import { useAccion, useTitulo } from '../../hooks/base';
import { useCatalogoListar, useConfiguracionVer, useFichaVer } from '../../hooks/catalogo';
import { T } from '../../i18n/textos';
import { maximo } from '../../services/carrito';
import type { Ficha } from '../../services/tipos';
import { useCarrito } from '../../store/carrito';
import { usePreferencias } from '../../store/preferencias';
import { useSesion } from '../../store/sesion';

const t = T.ficha;
export function FichaProducto() {
  const { id = '' } = useParams();
  return <Estado key={id} consulta={useFichaVer('productos', id)}>{(p) => <Contenido p={p} />}</Estado>;
}
function Contenido({ p }: { p: Ficha }) {
  useTitulo(p.nombre);
  const ir = useNavigate();
  const cfg = useConfiguracionVer();
  const usd = usePreferencias((s) => s.usd);
  const rol = useSesion((s) => s.usuario?.rol);
  const { poner, abrir, items } = useCarrito();
  const [n, setN] = useState(1);
  const relacionadas = useCatalogoListar('productos', `comunidad=${p.comunidad.id}`).datos?.items.filter((x) => x.id !== p.id) ?? [];
  const tope = maximo({ tipo: p.tipo!, stock: p.stock! });
  const agregar = useAccion(async (comprar: boolean) => {
    const ya = items.find((i) => i.productoId === p.id)?.cantidad ?? 0;
    const cantidad = comprar ? Math.max(ya, n) : Math.min(ya + n, tope);
    await poner({ productoId: p.id, nombre: p.nombre, precio: p.precio, tipo: p.tipo!, stock: p.stock!, cantidad, artesano: p.artesano.nombre, foto: p.fotos[0]?.url ?? null, disponible: true, importe: 0 }, cantidad);
    if (comprar) ir('/checkout'); else abrir(true);
  });
  const estado = p.tipo === 'DIGITAL' ? t.digital : !p.stock ? t.agotado : p.stock <= 3 ? t.pocas(p.stock) : t.disponible;
  const compra = (
    <>
      <p className="flex items-center gap-2"><span aria-hidden className={`size-2.5 rounded-full ${tope ? 'bg-selva' : 'bg-error'}`} />{estado}</p>
      {rol && rol !== 'COMPRADOR' ? <Nota>{t.soloCompradores}</Nota> : tope > 0 && <>
        {tope > 1 && <div className="flex items-center justify-between"><span>{t.cantidad}</span><Cantidad etiqueta={t.cantidad} valor={n} max={tope} onCambio={setN} /></div>}
        {agregar.error && <Nota tono="error" titulo={agregar.error.message} />}
        <div className="space-y-3"><Boton className="w-full" ocupado={agregar.enCurso} onClick={() => agregar.ejecutar(false)}>{t.agregar}</Boton><Boton variante="borde" className="w-full" disabled={agregar.enCurso} onClick={() => agregar.ejecutar(true)}>{t.comprar}</Boton></div>
      </>}
      <Datos pares={[[t.comunidad, `${p.comunidad.nombre}, ${T.comunidades.pueblo.toLowerCase()} ${p.comunidad.pueblo}`], [t.material, p.material], [t.tecnica, p.tecnica], [t.dimensiones, p.dimensiones], [t.peso, p.pesoGramos && t.gramos(p.pesoGramos)]]} />
    </>
  );
  const detalle = p.tipo === 'FISICO' && cfg && <section><h2 className="mb-2 text-2xl!">{t.envio}</h2><p>{t.envioTexto(cfg.diasPreparacion)}{p.permiteRecojo && ` ${t.recojo}`}</p></section>;
  return <FichaBase p={p} tipo="productos" relacionadas={relacionadas} tipoCambio={usd ? cfg?.tipoCambioUsd : undefined} compra={compra} detalle={detalle} />;
}
