import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator.js';
import { DocumentosService } from './documentos.service.js';

@ApiTags('Revisión')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('api/revision')
export class RevisionController {
  constructor(private readonly documentos: DocumentosService) {}

  @Get()
  @ApiOperation({ summary: 'Lista documentos y catálogos pendientes de revisión' })
  async listar() {
    const data = await this.documentos.listarRevision();
    return { success: true, data };
  }
}
