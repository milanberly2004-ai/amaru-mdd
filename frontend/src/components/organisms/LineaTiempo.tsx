import { ETIQUETAS, T } from '../../i18n/textos';
import { fechaHora } from '../../services/formato';
import type { EventoEnvio } from '../../services/tipos';

export function LineaTiempo({ eventos }: { eventos: EventoEnvio[] }) {
  return (
    <ol className="space-y-4 border-l-2 border-arena pl-5" aria-label={T.envio.seguimiento}>
      {eventos.map((e, i) => (
        <li key={e.id} className="relative">
          <span aria-hidden className={`absolute -left-[1.72rem] top-1.5 size-3 rounded-full ${i === eventos.length - 1 ? 'bg-terracota' : 'bg-dorado'}`} />
          <p className="font-semibold">{ETIQUETAS[e.estado]}</p><p>{e.descripcion}</p><time dateTime={e.ocurridoEn} className="text-base text-tinta-2">{fechaHora(e.ocurridoEn)}</time>
        </li>
      ))}
    </ol>
  );
}
