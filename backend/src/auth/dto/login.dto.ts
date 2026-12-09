import { IsString, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'admin' })
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @MinLength(1)
  usuario!: string;

  @ApiProperty({ example: 'clave-segura-123' })
  @IsString()
  @MinLength(1)
  clave!: string;
}
