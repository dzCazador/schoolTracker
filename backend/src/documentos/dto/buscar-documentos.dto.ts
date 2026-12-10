import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class BuscarDocumentosDto {
  @ApiPropertyOptional({ description: 'Texto libre a buscar', example: 'lengua 2026' })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value : undefined))
  q?: string;

  @ApiPropertyOptional({ description: 'Año lectivo para filtrar resultados', example: 2026, minimum: 2000, maximum: 2100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  anioLectivo?: number;

  @ApiPropertyOptional({ description: 'Año de cursada para filtrar resultados (1 a 6)', example: '1', enum: ['1', '2', '3', '4', '5', '6'] })
  @IsOptional()
  @IsIn(['1', '2', '3', '4', '5', '6'], { message: 'El curso debe ser un valor entre 1 y 6' })
  curso?: string;

  @ApiPropertyOptional({ description: 'División para filtrar resultados (requiere curso)', example: 'A', maxLength: 10 })
  @IsOptional()
  @IsString()
  @MaxLength(10, { message: 'La división no puede superar los 10 caracteres' })
  @Transform(({ value }) => {
    if (typeof value !== 'string') return undefined;
    const normalizado = value.trim().toUpperCase();
    return normalizado || undefined;
  })
  division?: string;

  @ApiPropertyOptional({ description: 'Cantidad máxima de resultados', default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;

  @ApiPropertyOptional({ description: 'Desplazamiento para paginación', default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset: number = 0;
}
