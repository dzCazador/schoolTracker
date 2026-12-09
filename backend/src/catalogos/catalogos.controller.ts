import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../common/decorators/current-user.decorator.js';
import { CatalogosService } from './catalogos.service.js';
import { CreateMateriaDto } from './dto/create-materia.dto.js';
import { UpdateMateriaDto } from './dto/update-materia.dto.js';
import { CreateProfesorDto } from './dto/create-profesor.dto.js';
import { UpdateProfesorDto } from './dto/update-profesor.dto.js';
import { FusionarCatalogoDto } from './dto/fusionar-catalogo.dto.js';

@ApiTags('Catálogos')
@ApiBearerAuth()
@Controller('api')
export class CatalogosController {
  constructor(private readonly catalogos: CatalogosService) {}

  @Get('escuelas')
  @ApiOperation({ summary: 'Lista las escuelas activas' })
  async listarEscuelas() {
    const data = await this.catalogos.listarEscuelas();
    return { success: true, data };
  }

  @Get('materias')
  @ApiOperation({ summary: 'Busca materias por nombre normalizado' })
  @ApiQuery({ name: 'q', required: false, description: 'Texto a buscar' })
  async listarMaterias(@Query('q') q?: string) {
    const data = await this.catalogos.listarMaterias(q);
    return { success: true, data };
  }

  @Post('materias')
  @Roles('ADMIN', 'PROFESOR')
  @ApiOperation({ summary: 'Crea una materia (queda pendiente si no es ADMIN)' })
  async crearMateria(@Body() dto: CreateMateriaDto, @CurrentUser() actor: UsuarioAutenticado) {
    const data = await this.catalogos.crearMateria(dto, actor.sub, actor.rol === 'ADMIN');
    return { success: true, data };
  }

  @Patch('materias/:id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Corrige una materia y la marca como aprobada' })
  async actualizarMateria(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMateriaDto,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    const data = await this.catalogos.actualizarMateria(id, dto, actor.sub);
    return { success: true, data };
  }

  @Post('materias/:id/fusionar')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Fusiona una materia en otra y reapunta sus documentos' })
  async fusionarMateria(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FusionarCatalogoDto,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    const data = await this.catalogos.fusionarMateria(id, dto.destinoId, actor.sub);
    return { success: true, data };
  }

  @Get('profesores')
  @ApiOperation({ summary: 'Busca profesores por apellido o nombre normalizado' })
  @ApiQuery({ name: 'q', required: false, description: 'Texto a buscar' })
  async listarProfesores(@Query('q') q?: string) {
    const data = await this.catalogos.listarProfesores(q);
    return { success: true, data };
  }

  @Post('profesores')
  @Roles('ADMIN', 'PROFESOR')
  @ApiOperation({ summary: 'Crea un profesor (queda pendiente si no es ADMIN)' })
  async crearProfesor(@Body() dto: CreateProfesorDto, @CurrentUser() actor: UsuarioAutenticado) {
    const data = await this.catalogos.crearProfesor(dto, actor.sub, actor.rol === 'ADMIN');
    return { success: true, data };
  }

  @Patch('profesores/:id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Corrige un profesor y lo marca como aprobado' })
  async actualizarProfesor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProfesorDto,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    const data = await this.catalogos.actualizarProfesor(id, dto, actor.sub);
    return { success: true, data };
  }

  @Post('profesores/:id/fusionar')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Fusiona un profesor en otro y reapunta sus documentos y escuelas' })
  async fusionarProfesor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FusionarCatalogoDto,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    const data = await this.catalogos.fusionarProfesor(id, dto.destinoId, actor.sub);
    return { success: true, data };
  }
}
