import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsString, Matches, MinLength } from 'class-validator';

export enum RolUsuarioDto {
  ADMIN = 'ADMIN',
  PROFESOR = 'PROFESOR',
}

export class CreateUsuarioDto {
  @ApiProperty({ example: 'profesores' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @MinLength(3)
  @Matches(/^\S+$/, { message: 'El usuario no debe contener espacios' })
  usuario!: string;

  @ApiProperty({ example: 'clave-segura-123' })
  @IsString()
  @MinLength(12, { message: 'La clave debe tener al menos 12 caracteres' })
  clave!: string;

  @ApiProperty({ enum: RolUsuarioDto })
  @IsEnum(RolUsuarioDto, { message: 'El rol debe ser ADMIN o PROFESOR' })
  rol!: RolUsuarioDto;

  @ApiProperty({ example: true, required: false, default: true })
  @IsBoolean()
  activo: boolean = true;
}
