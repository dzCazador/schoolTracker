import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { DocumentosController } from './documentos.controller.js';
import { DocumentosService } from './documentos.service.js';
import { RevisionController } from './revision.controller.js';

@Module({
  imports: [StorageModule],
  controllers: [DocumentosController, RevisionController],
  providers: [DocumentosService],
  exports: [DocumentosService],
})
export class DocumentosModule {}
