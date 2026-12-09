import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { envSchema, envValidationOptions } from './config/env.validation.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validationSchema: envSchema,
      validationOptions: envValidationOptions,
    }),
  ],
})
export class AppModule {}
