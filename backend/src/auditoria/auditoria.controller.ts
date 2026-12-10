import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator.js';
import { AuditoriaService } from './auditoria.service.js';
import { ListarAuditoriaDto } from './dto/listar-auditoria.dto.js';

@ApiTags('Auditoría')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('api/auditoria')
export class AuditoriaController {
  constructor(private readonly auditoria: AuditoriaService) {}

  @Get()
  @ApiOperation({ summary: 'Lista el historial de auditoría con filtros' })
  async listar(@Query() query: ListarAuditoriaDto) {
    const { data, meta } = await this.auditoria.listar(query);
    return { success: true, data, meta };
  }
}
