import { useState } from 'react';
import { Boton } from '../../components/atoms/Boton';
import { Campo } from '../../components/atoms/Campo';
import { Estado } from '../../components/molecules/Estado';
import { Formulario } from '../../components/molecules/Formulario';
import { Tabla } from '../../components/molecules/Tabla';
import { useFormulario, useTitulo } from '../../hooks/base';
import { useComunidadListar } from '../../hooks/catalogo';
import { useComunidadCrear, useUsuarioCrear } from '../../hooks/gestion';
import { ETIQUETAS, T } from '../../i18n/textos';
import { useAvisos } from '../../store/avisos';

const t = T.admin, c = T.comunidades;
export function Comunidades() {
  useTitulo(t.comunidades);
  const lista = useComunidadListar(), crear = useComunidadCrear(), usuario = useUsuarioCrear();
  const avisar = useAvisos((s) => s.mostrar);
  const vacia = { nombre: '', pueblo: '', historia: '' }, vacio = { nombre: '', email: '', clave: '', rol: 'COORDINADOR', comunidadId: '' };
  const f = useFormulario(vacia, crear.error), g = useFormulario(vacio, usuario.error);
  const [recojo, setRecojo] = useState(true);
  return (
    <><h1>{t.comunidades}</h1>
      <Estado consulta={lista}>{(d) => <Tabla titulo={t.comunidades} columnas={[t.nombre, t.pueblo, c.artesanos, c.artesanias, c.experiencias]} filas={d.map((x) => ({ id: x.id, celdas: [x.nombre, x.pueblo, x.artesanos, x.productos, x.experiencias] }))} />}</Estado>
      <div className="grid gap-10 xl:grid-cols-2">
        <section><h2 className="mb-4 text-2xl!">{t.crearComunidad}</h2><Formulario error={crear.error} onEnviar={async () => { const { historia, ...d } = f.valores; if ((await crear.ejecutar({ ...d, ...(historia ? { historia } : {}), permiteRecojo: recojo })).ok) { f.poner(vacia); avisar(t.comunidadCreada); lista.recargar(); } }}>
          <Campo etiqueta={t.nombre} requerido maxLength={120} {...f.campo('nombre')} /><Campo etiqueta={t.pueblo} requerido maxLength={80} {...f.campo('pueblo')} /><Campo etiqueta={t.historia} filas={3} maxLength={5000} {...f.campo('historia')} /><label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={recojo} onChange={(e) => setRecojo(e.target.checked)} className="size-5 accent-terracota" />{t.recojo}</label><Boton type="submit" ocupado={crear.enCurso}>{t.crearComunidad}</Boton></Formulario></section>
        <section><h2 className="mb-4 text-2xl!">{t.crearUsuario}</h2><Formulario error={usuario.error} onEnviar={async () => { const { comunidadId, ...d } = g.valores; if ((await usuario.ejecutar({ ...d, ...(d.rol === 'COORDINADOR' ? { comunidadId } : {}) })).ok) { g.poner(vacio); avisar(t.usuarioCreado); } }}>
          <Campo etiqueta={t.rol} opciones={[['COORDINADOR', ETIQUETAS.COORDINADOR], ['ADMINISTRADOR', ETIQUETAS.ADMINISTRADOR]]} {...g.campo('rol')} />{g.valores.rol === 'COORDINADOR' && <Campo etiqueta={T.catalogo.comunidad} requerido opciones={[['', T.cuenta.elige], ...(lista.datos ?? []).map((x) => [x.id, x.nombre] as const)]} {...g.campo('comunidadId')} />}<Campo etiqueta={T.cuenta.nombre} requerido {...g.campo('nombre')} /><Campo etiqueta={T.cuenta.correo} tipo="email" requerido autoComplete="off" {...g.campo('email')} /><Campo etiqueta={t.clave} tipo="password" autoComplete="new-password" requerido ayuda={T.cuenta.claveAyuda} {...g.campo('clave')} /><Boton type="submit" ocupado={usuario.enCurso}>{t.crearUsuario}</Boton></Formulario></section>
      </div></>
  );
}
