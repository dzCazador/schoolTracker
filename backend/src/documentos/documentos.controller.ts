import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DocumentosService } from './documentos.service.js';
import { BuscarDocumentosDto } from './dto/buscar-documentos.dto.js';

@ApiTags('Documentos')
@ApiBearerAuth()
@Controller('api/documentos')
export class DocumentosController {
  constructor(private readonly documentos: DocumentosService) {}

  @Get('buscar')
  @ApiOperation({ summary: 'Busca documentos por texto libre' })
  async buscar(@Query() query: BuscarDocumentosDto) {
    const { data, meta } = await this.documentos.buscar(query);
    return { success: true, data, meta };
  }
}
