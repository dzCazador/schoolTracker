import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class ListarAuditoriaDto {
  @ApiPropertyOptional({ description: 'Filtra por nombre de entidad', example: 'Document' })
  @IsOptional()
  @IsString({ message: 'La entidad debe ser texto' })
  entidad?: string;

  @ApiPropertyOptional({ description: 'Filtra por ID de la entidad', format: 'uuid' })
  @IsOptional()
  @IsUUID('4', { message: 'El entidadId debe ser un UUID válido' })
  entidadId?: string;

  @ApiPropertyOptional({ description: 'Filtra por ID del usuario actor', format: 'uuid' })
  @IsOptional()
  @IsUUID('4', { message: 'El usuarioId debe ser un UUID válido' })
  usuarioId?: string;

  @ApiPropertyOptional({ description: 'Fecha desde (ISO 8601)', example: '2026-01-01' })
  @IsOptional()
  @IsDateString({}, { message: 'La fecha "desde" debe ser una fecha ISO válida' })
  desde?: string;

  @ApiPropertyOptional({ description: 'Fecha hasta (ISO 8601)', example: '2026-12-31' })
  @IsOptional()
  @IsDateString({}, { message: 'La fecha "hasta" debe ser una fecha ISO válida' })
  hasta?: string;

  @ApiPropertyOptional({ description: 'Cantidad máxima de registros', default: 50, minimum: 1, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El límite debe ser un número entero' })
  @Min(1, { message: 'El límite debe ser al menos 1' })
  @Max(200, { message: 'El límite no puede superar 200' })
  limit?: number;

  @ApiPropertyOptional({ description: 'Cantidad de registros a omitir', default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El offset debe ser un número entero' })
  @Min(0, { message: 'El offset no puede ser negativo' })
  offset?: number;
}
