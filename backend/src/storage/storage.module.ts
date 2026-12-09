import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { STORAGE_PORT } from './storage-port.js';
import { SupabaseStorageAdapter } from './supabase-storage.adapter.js';

@Module({
  providers: [
    SupabaseStorageAdapter,
    {
      provide: STORAGE_PORT,
      inject: [ConfigService, SupabaseStorageAdapter],
      useFactory: (config: ConfigService, supabase: SupabaseStorageAdapter) => {
        const provider = (config.get<string>('STORAGE_PROVIDER') ?? 'SUPABASE').trim().toUpperCase();
        if (provider === 'SUPABASE') return supabase;
        throw new Error(`Proveedor de almacenamiento no soportado en este flujo: ${provider}`);
      },
    },
  ],
  exports: [STORAGE_PORT],
})
export class StorageModule {}
