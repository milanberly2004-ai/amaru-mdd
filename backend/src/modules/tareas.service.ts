import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { config } from '../infrastructure/config';
import { ArtesanosService } from './artesanos.service';
import { EnviosService } from './envios.service';
import { PagosService } from './pagos.service';
import { Notificaciones } from './soporte.service';

@Injectable()
export class TareasService {
  private readonly log = new Logger('Tareas');
  constructor(private readonly pagos: PagosService, private readonly envios: EnviosService, private readonly artesanos: ArtesanosService, private readonly avisos: Notificaciones) {}

  @Interval(60_000) async cadaMinuto() {
    if (!config.tareas) return;
    await this.intentar('conciliar', () => this.pagos.conciliarPendientes());
    await this.intentar('reembolsos', () => this.pagos.procesarReembolsos());
    await this.intentar('correo', () => this.avisos.enviarPendientes());
  }
  @Interval(3_600_000) async cadaHora() {
    if (!config.tareas) return;
    await this.intentar('plazos', () => this.envios.marcarVencidos());
    await this.intentar('consentimientos', () => this.artesanos.despublicarSinConsentimiento());
  }
  /** Permite al administrador no esperar al próximo ciclo. */
  async ejecutarTodo() {
    const pagosConciliados = await this.pagos.conciliarPendientes();
    await this.pagos.procesarReembolsos();
    const enviosEnRiesgo = await this.envios.marcarVencidos();
    const despublicadas = await this.artesanos.despublicarSinConsentimiento();
    await this.avisos.enviarPendientes();
    return { pagosConciliados, enviosEnRiesgo, despublicadas };
  }
  private async intentar(nombre: string, f: () => Promise<unknown>) {
    try { await f(); } catch (e) { this.log.error(`${nombre}: ${(e as Error).message}`); }
  }
}
