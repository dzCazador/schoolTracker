import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class MarcarRevisionDocumentoDto {
  @ApiPropertyOptional({
    description: 'Motivo por el que el documento requiere revisión',
    maxLength: 500,
    example: 'El archivo escaneado salió cortado',
  })
  @IsOptional()
  @IsString({ message: 'El motivo debe ser texto' })
  @MaxLength(500, { message: 'El motivo no puede superar los 500 caracteres' })
  motivo?: string;
}
