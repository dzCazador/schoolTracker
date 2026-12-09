import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../common/decorators/current-user.decorator.js';
import { UsuariosService } from './usuarios.service.js';
import { CreateUsuarioDto } from './dto/create-usuario.dto.js';
import { UpdateUsuarioDto } from './dto/update-usuario.dto.js';
import { CambiarClaveDto } from './dto/cambiar-clave.dto.js';

@ApiTags('Usuarios')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('api/usuarios')
export class UsuariosController {
  constructor(private readonly usuarios: UsuariosService) {}

  @Get()
  @ApiOperation({ summary: 'Lista los usuarios del sistema' })
  async listar() {
    const data = await this.usuarios.listar();
    return { success: true, data };
  }

  @Post()
  @ApiOperation({ summary: 'Crea un usuario con rol y clave inicial' })
  async crear(@Body() dto: CreateUsuarioDto, @CurrentUser() actor: UsuarioAutenticado) {
    const data = await this.usuarios.crear(dto, actor.sub);
    return { success: true, data };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualiza rol o estado activo de un usuario' })
  async actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUsuarioDto,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    const data = await this.usuarios.actualizar(id, dto, actor.sub);
    return { success: true, data };
  }

  @Post(':id/clave')
  @ApiOperation({ summary: 'Restablece la clave de un usuario' })
  async cambiarClave(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CambiarClaveDto,
    @CurrentUser() actor: UsuarioAutenticado,
  ) {
    const data = await this.usuarios.cambiarClave(id, dto, actor.sub);
    return { success: true, data };
  }
}
