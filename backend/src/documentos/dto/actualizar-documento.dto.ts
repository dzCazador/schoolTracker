import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { DocumentType } from '@prisma/client';
import { CursoBorradorDto } from './crear-borrador-documento.dto.js';

export class ActualizarDocumentoDto {
  @ApiPropertyOptional({ description: 'Título del documento', minLength: 3, maxLength: 200 })
  @IsOptional()
  @IsString({ message: 'El título debe ser texto' })
  @Length(3, 200, { message: 'El título debe tener entre 3 y 200 caracteres' })
  titulo?: string;

  @ApiPropertyOptional({ description: 'Descripción opcional del documento', maxLength: 1000 })
  @IsOptional()
  @IsString({ message: 'La descripción debe ser texto' })
  @MaxLength(1000, { message: 'La descripción no puede superar los 1000 caracteres' })
  descripcion?: string;

  @ApiPropertyOptional({ description: 'ID de la escuela', format: 'uuid' })
  @IsOptional()
  @IsUUID('4', { message: 'La escuela seleccionada no es válida' })
  escuelaId?: string;

  @ApiPropertyOptional({ description: 'Tipo de documento', enum: DocumentType })
  @IsOptional()
  @IsEnum(DocumentType, { message: 'El tipo de documento no es válido' })
  tipo?: DocumentType;

  @ApiPropertyOptional({ description: 'IDs de materias asociadas', type: [String] })
  @IsOptional()
  @IsArray({ message: 'Las materias deben enviarse como una lista' })
  @ArrayMinSize(1, { message: 'Debés seleccionar al menos una materia' })
  @IsUUID('4', { each: true, message: 'Una de las materias seleccionadas no es válida' })
  materiaIds?: string[];

  @ApiPropertyOptional({ description: 'Cursos a los que aplica el documento', type: [CursoBorradorDto] })
  @IsOptional()
  @IsArray({ message: 'Los cursos deben enviarse como una lista' })
  @ArrayMinSize(1, { message: 'Debés indicar al menos un curso' })
  @ValidateNested({ each: true })
  @Type(() => CursoBorradorDto)
  cursos?: CursoBorradorDto[];

  @ApiPropertyOptional({ description: 'IDs de profesores asociados', type: [String] })
  @IsOptional()
  @IsArray({ message: 'Los profesores deben enviarse como una lista' })
  @IsUUID('4', { each: true, message: 'Uno de los profesores seleccionados no es válido' })
  profesorIds?: string[];

  @ApiPropertyOptional({
    description: 'Palabras clave manuales del documento',
    type: [String],
    example: ['Geometría', '1er año'],
  })
  @IsOptional()
  @IsArray({ message: 'Las palabras clave deben enviarse como una lista' })
  @ArrayMaxSize(15, { message: 'Podés cargar hasta 15 palabras clave' })
  @IsString({ each: true, message: 'Cada palabra clave debe ser texto' })
  @Length(2, 60, { each: true, message: 'Cada palabra clave debe tener entre 2 y 60 caracteres' })
  palabrasClave?: string[];
}
