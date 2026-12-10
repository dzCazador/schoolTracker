import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { DocumentosService } from './documentos.service.js';
import { ActualizarDocumentoDto } from './dto/actualizar-documento.dto.js';
import { BuscarDocumentosDto } from './dto/buscar-documentos.dto.js';
import { CrearBorradorDocumentoDto } from './dto/crear-borrador-documento.dto.js';
import { FusionarDocumentoDto } from './dto/fusionar-documento.dto.js';
import { MarcarRevisionDocumentoDto } from './dto/marcar-revision-documento.dto.js';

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
    const data = await this.documentos.generarUrlDescarga(id, archivoId, actor.sub, actor.rol);
    return { success: true, data };
  }

  @Patch(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Actualiza los metadatos de un documento' })
  async actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarDocumentoDto,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    const data = await this.documentos.actualizar(id, dto, actor.sub);
    return { success: true, data };
  }

  @Post(':id/marcar-revision')
  @ApiOperation({ summary: 'Marca un documento como pendiente de revisión' })
  async marcarRevision(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarcarRevisionDocumentoDto,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    const data = await this.documentos.marcarRevision(id, actor.sub, dto.motivo);
    return { success: true, data };
  }

  @Post(':id/publicar')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Publica un documento en revisión y lo vuelve a estado activo' })
  async publicar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    const data = await this.documentos.publicar(id, actor.sub);
    return { success: true, data };
  }

  @Delete(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Realiza la baja lógica de un documento' })
  async eliminar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    const data = await this.documentos.eliminar(id, actor.sub);
    return { success: true, data };
  }

  @Post(':id/fusionar')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Fusiona un documento en otro y reapunta sus archivos y relaciones' })
  async fusionar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FusionarDocumentoDto,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    const data = await this.documentos.fusionar(id, dto.destinoId, actor.sub);
    return { success: true, data };
  }
}
