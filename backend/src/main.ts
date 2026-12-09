import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { esVerdadero } from './config/env.validation.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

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
        .build(),
    );

    SwaggerModule.setup('api', app, document);
  }

  await app.listen(config.get<number>('PORT') ?? 4000);
}

void bootstrap();
