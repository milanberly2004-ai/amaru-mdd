import { useState } from 'react';
import { useSolicitudResolver } from '../../hooks/gestion';
import { T } from '../../i18n/textos';
import { Boton } from '../atoms/Boton';
import { Campo } from '../atoms/Campo';
import { Formulario } from '../molecules/Formulario';
import { Nota } from '../molecules/Nota';

const t = T.admin;
export function Resolver({ recurso, bloqueada, onListo }: { recurso: string; bloqueada?: boolean; onListo(m: string): void }) {
  const resolver = useSolicitudResolver();
  const [observar, setObservar] = useState(false);
  const [texto, setTexto] = useState('');
  if (observar) return (
    <Formulario error={resolver.error} className="space-y-3" onEnviar={async () => { if ((await resolver.ejecutar(recurso, texto)).ok) onListo(t.observado); }}>
      <Campo etiqueta={t.observacion} requerido filas={3} maxLength={1000} name="observacion" value={texto} onChange={(e) => setTexto(e.target.value)} error={resolver.error?.campos.observacion} />
      <div className="flex flex-wrap gap-3"><Boton type="submit" ocupado={resolver.enCurso}>{t.enviarObservacion}</Boton><Boton variante="borde" onClick={() => setObservar(false)}>{T.acciones.volver}</Boton></div></Formulario>
  );
  return <div className="space-y-3">{resolver.error && <Nota tono="error" titulo={resolver.error.message} />}<div className="flex flex-wrap gap-3"><Boton disabled={bloqueada} ocupado={resolver.enCurso} onClick={async () => { if ((await resolver.ejecutar(recurso)).ok) onListo(t.aprobado); }}>{t.aprobar}</Boton><Boton variante="borde" onClick={() => setObservar(true)}>{t.observar}</Boton></div></div>;
}
