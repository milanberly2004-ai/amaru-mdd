import { INestApplication, Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { DataSource } from 'typeorm';
import { AdminController, ComisionesController, LiquidacionesController } from './controllers/admin.controller';
import { ExperienciasController, ProductosController } from './controllers/catalogo.controller';
import { ArtesanosController, AuthController, ComunidadesController, ConsentimientosController, SistemaController } from './controllers/cuenta.controller';
import { FiltroErrores, GuardaAcceso, erroresDeValidacion } from './controllers/http';
import { CarritoController, EnviosController, PagosController, PedidosController, ResenasController, ReservasController } from './controllers/operaciones.controller';
import { FileStorage, LogisticsOperator, MailService, PaymentGateway } from './domain/puertos';
import { AlmacenLocal, CorreoSmtp, LogisticaMock, LogisticaReal, PasarelaMock, PasarelaReal } from './infrastructure/adaptadores';
import { config } from './infrastructure/config';
import { NombresSnake, esquemas } from './infrastructure/esquemas';
import { AdminService } from './modules/admin.service';
import { ArtesanosService } from './modules/artesanos.service';
import { AuthService } from './modules/auth.service';
import { CatalogoService } from './modules/catalogo.service';
import { ComisionesService } from './modules/comisiones.service';
import { EnviosService } from './modules/envios.service';
import { PagosService } from './modules/pagos.service';
import { PedidosService } from './modules/pedidos.service';
import { ResenasService } from './modules/resenas.service';
import { ReservasService } from './modules/reservas.service';
import { Bitacora, Configuracion, Notificaciones } from './modules/soporte.service';
import { TareasService } from './modules/tareas.service';

const baseDatos = {
  provide: DataSource,
  useFactory: async () => {
    const ds = new DataSource({ type: 'postgres', ...config.baseDatos, entities: esquemas, namingStrategy: new NombresSnake(), synchronize: false });
    // El esquema lo crea database/schema.sql; aquí solo se espera a que la base responda
    for (let intento = 1; ; intento++) {
      try { return await ds.initialize(); } catch (e) {
        if (intento >= 15) throw e;
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  },
};

@Module({
  imports: [
    JwtModule.register({ secret: config.jwtSecreto, signOptions: { expiresIn: '15m', algorithm: 'HS256' }, verifyOptions: { algorithms: ['HS256'] } }),
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 600 }], skipIf: () => process.env.NODE_ENV === 'test' }),
    ScheduleModule.forRoot(),
  ],
  controllers: [AuthController, ArtesanosController, ComunidadesController, ConsentimientosController, SistemaController, ProductosController, ExperienciasController, CarritoController, PedidosController,
    PagosController, EnviosController, ReservasController, ResenasController, AdminController, ComisionesController, LiquidacionesController],
  providers: [
    baseDatos,
    { provide: PaymentGateway, useClass: config.pasarela.modo === 'real' ? PasarelaReal : PasarelaMock },
    { provide: LogisticsOperator, useClass: config.logistica.modo === 'real' ? LogisticaReal : LogisticaMock },
    { provide: FileStorage, useClass: AlmacenLocal },
    { provide: MailService, useClass: CorreoSmtp },
    { provide: APP_GUARD, useClass: ThrottlerGuard }, { provide: APP_GUARD, useClass: GuardaAcceso }, { provide: APP_FILTER, useClass: FiltroErrores },
    Bitacora, Configuracion, Notificaciones, AuthService, ArtesanosService, CatalogoService, PedidosService, ReservasService, PagosService, EnviosService, ResenasService, AdminService, ComisionesService, TareasService,
  ],
})
export class AppModule {
  constructor(private readonly ds: DataSource) {}
  async onApplicationShutdown() { if (this.ds.isInitialized) await this.ds.destroy(); }
}

export function configurar(app: INestApplication) {
  app.setGlobalPrefix('api/v1');
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, exceptionFactory: erroresDeValidacion }));
  app.enableShutdownHooks();
}
