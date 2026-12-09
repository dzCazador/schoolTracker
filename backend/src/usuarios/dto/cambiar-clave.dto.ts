import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class CambiarClaveDto {
  @ApiProperty({ example: 'nueva-clave-segura-123' })
  @IsString()
  @MinLength(12, { message: 'La clave debe tener al menos 12 caracteres' })
  clave!: string;
}
