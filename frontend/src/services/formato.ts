const pen = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const zona = 'America/Lima';
export const soles = (n: number) => pen.format(n);
/** Referencia informativa: todo se cobra en soles. */
export const dolares = (n: number, tipoCambio: number) => usd.format(n / tipoCambio).replace('$', 'US$ ');
export const porcentaje = (n: number) => `${Math.round(n * 1000) / 10} %`;
const comoFecha = (f: string) => new Date(f.length === 10 ? `${f}T12:00:00-05:00` : f);
export const fecha = (f: string) => comoFecha(f).toLocaleDateString('es-PE', { timeZone: zona, day: 'numeric', month: 'long', year: 'numeric' });
export const fechaCorta = (f: string) => comoFecha(f).toLocaleDateString('es-PE', { timeZone: zona, day: '2-digit', month: '2-digit', year: 'numeric' });
export const diaSemana = (f: string) => comoFecha(f).toLocaleDateString('es-PE', { timeZone: zona, weekday: 'long', day: 'numeric', month: 'long' });
export const fechaHora = (f: string) => comoFecha(f).toLocaleString('es-PE', { timeZone: zona, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const hoyLima = () => new Date().toLocaleDateString('en-CA', { timeZone: zona });
export const sumarDias = (f: string, dias: number) => new Date(Date.parse(`${f}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
export const duracion = (min: number) => (min % 1440 === 0 ? `${min / 1440} d` : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);
