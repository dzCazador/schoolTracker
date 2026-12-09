import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';

export class CreateMateriaDto {
  @ApiProperty({ example: 'Matemática', minLength: 2, maxLength: 120 })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Length(2, 120, { message: 'El nombre debe tener entre 2 y 120 caracteres' })
  nombre!: string;
}
