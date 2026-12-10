import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { esVerdadero } from './config/env.validation.js';
import { SpaFallbackFilter } from './common/filters/spa-fallback.filter.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  const logger = new Logger('Bootstrap');

  const origins = config
    .getOrThrow<string>('CORS_ORIGINS')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({ origin: origins });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  const swaggerActivo =
    esVerdadero(config.get<string>('SWAGGER_HABILITADO')) ||
    config.get<string>('NODE_ENV') !== 'production';

  if (swaggerActivo) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Biblioteca de fotocopias API')
        .setDescription('API de búsqueda y carga de fotocopias y materiales de cátedra.')
        .setVersion('1.0')
        .addBearerAuth()
        .addTag('Autenticación', 'Acceso y sesión de usuarios')
        .addTag('Usuarios', 'Administración de cuentas y roles')
        .addTag('Catálogos', 'Escuelas, materias y profesores')
        .addTag('Documentos', 'Búsqueda y gestión de documentos de cátedra')
        .addTag('Salud', 'Estado de la API y dependencias')
        .build(),
    );

    SwaggerModule.setup('api', app, document);
  }

  const currentDir = fileURLToPath(new URL('.', import.meta.url));
  const configuredFrontendDist = config.get<string>('FRONTEND_DIST')?.trim();
  const frontendDist = configuredFrontendDist
    ? resolve(configuredFrontendDist)
    : resolve(currentDir, '../../frontend/out');

  if (existsSync(frontendDist)) {
    app.useStaticAssets(frontendDist, { extensions: ['html'], redirect: false });
    logger.log(`Frontend estático servido desde: ${frontendDist}`);
  } else {
    logger.warn(
      `No se encontró el build del frontend en "${frontendDist}". La API sigue disponible sin archivos estáticos.`,
    );
  }

  app.useGlobalFilters(new SpaFallbackFilter(existsSync(frontendDist) ? frontendDist : null));

  await app.listen(config.get<number>('PORT') ?? 4000);
}

void bootstrap();
