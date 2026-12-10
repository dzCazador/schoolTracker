import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { DocumentosService } from './documentos.service.js';
import { BuscarDocumentosDto } from './dto/buscar-documentos.dto.js';
import { CrearBorradorDocumentoDto } from './dto/crear-borrador-documento.dto.js';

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

  @Post('borradores')
  @Roles('ADMIN', 'PROFESOR')
  @ApiOperation({ summary: 'Crea un borrador de documento y devuelve URLs de subida firmadas' })
  async crearBorrador(@Body() dto: CrearBorradorDocumentoDto, @CurrentUser() actor: UsuarioAutenticado) {
    const data = await this.documentos.crearBorrador(dto, actor.sub);
    return { success: true, data };
  }

  @Post(':id/confirmar')
  @Roles('ADMIN', 'PROFESOR')
  @ApiOperation({ summary: 'Confirma la carga de un borrador y activa el documento' })
  async confirmar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: UsuarioAutenticado) {
    const data = await this.documentos.confirmar(id, actor);
    return { success: true, data };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene la ficha completa de un documento' })
  async obtener(@Param('id', ParseUUIDPipe) id: string) {
    const data = await this.documentos.obtenerPorId(id);
    return { success: true, data };
  }

  @Get(':id/archivos/:archivoId/descarga')
  @ApiOperation({ summary: 'Genera una URL de descarga firmada para un archivo del documento' })
  async descargar(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('archivoId', ParseUUIDPipe) archivoId: string,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    const data = await this.documentos.generarUrlDescarga(id, archivoId, actor.sub);
    return { success: true, data };
  }
}
