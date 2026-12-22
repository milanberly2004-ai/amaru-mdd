import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { join, resolve } from 'path';
import { AppModule, configurar } from './app.module';
import { config } from './infrastructure/config';

async function iniciar() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  app.set('trust proxy', 1); // solo Nginx está delante
  configurar(app);
  app.useStaticAssets(join(resolve(config.archivos), 'publico'), { prefix: '/archivos/', index: false, maxAge: '30d' });
  const doc = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('AMARU-MDD API').setVersion('1.0')
    .setDescription('Artesanías y experiencias vivenciales de Madre de Dios. Errores: { codigo, mensaje, regla?, campos?, datos? }.').addBearerAuth().build());
  SwaggerModule.setup('api/docs', app, doc);
  await app.listen(config.puerto);
}
void iniciar();
