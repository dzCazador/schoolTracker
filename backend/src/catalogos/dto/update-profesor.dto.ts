import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length } from 'class-validator';

export class UpdateProfesorDto {
  @ApiProperty({ example: 'García', minLength: 2, maxLength: 120 })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(2, 120, { message: 'El apellido debe tener entre 2 y 120 caracteres' })
  apellido!: string;

  @ApiPropertyOptional({ example: 'María', minLength: 2, maxLength: 120 })
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(2, 120, { message: 'El nombre debe tener entre 2 y 120 caracteres' })
  nombre?: string;
}
