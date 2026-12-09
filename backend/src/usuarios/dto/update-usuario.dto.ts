import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { RolUsuarioDto } from './create-usuario.dto.js';

export class UpdateUsuarioDto {
  @ApiPropertyOptional({ enum: RolUsuarioDto })
  @IsOptional()
  @IsEnum(RolUsuarioDto, { message: 'El rol debe ser ADMIN o PROFESOR' })
  rol?: RolUsuarioDto;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
