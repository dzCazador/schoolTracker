import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsEnum,
  IsHexadecimal,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { DocumentType } from '@prisma/client';

export class ArchivoBorradorDto {
  @ApiProperty({ description: 'Nombre original del archivo', example: 'Guia-Matematica.pdf' })
  @IsString({ message: 'El nombre del archivo debe ser texto' })
  @IsNotEmpty({ message: 'El nombre del archivo es obligatorio' })
  @MaxLength(255, { message: 'El nombre del archivo no puede superar los 255 caracteres' })
  nombre!: string;

  @ApiProperty({ description: 'Tamaño del archivo en bytes', example: 1048576, minimum: 1 })
  @Type(() => Number)
  @IsInt({ message: 'El tamaño del archivo debe ser un número entero' })
  @Min(1, { message: 'El archivo no puede estar vacío' })
  tamanioBytes!: number;

  @ApiProperty({ description: 'Tipo MIME declarado del archivo', example: 'application/pdf' })
  @IsString({ message: 'El tipo MIME debe ser texto' })
  @IsNotEmpty({ message: 'El tipo MIME es obligatorio' })
  @MaxLength(120, { message: 'El tipo MIME es demasiado largo' })
  mimeType!: string;

  @ApiProperty({ description: 'Hash SHA-256 del archivo en hexadecimal', example: 'a'.repeat(64) })
  @IsString({ message: 'El hash SHA-256 debe ser texto' })
  @Length(64, 64, { message: 'El hash SHA-256 debe tener 64 caracteres hexadecimales' })
  @IsHexadecimal({ message: 'El hash SHA-256 debe ser hexadecimal' })
  sha256!: string;
}

export class CursoBorradorDto {
  @ApiProperty({ description: 'Año lectivo', example: 2026, minimum: 2000 })
  @Type(() => Number)
  @IsInt({ message: 'El año lectivo debe ser un número entero' })
  @Min(2000, { message: 'El año lectivo debe ser mayor o igual a 2000' })
  @Max(2100, { message: 'El año lectivo es inválido' })
  anioLectivo!: number;

  @ApiPropertyOptional({ description: 'Año de cursada (1 a 6)', example: '2' })
  @IsOptional()
  @IsString({ message: 'El año de cursada debe ser texto' })
  @Matches(/^[1-6]$/, { message: 'El año de cursada debe ser un valor entre 1 y 6' })
  anioCursada?: string;

  @ApiPropertyOptional({ description: 'División del curso', example: 'A' })
  @IsOptional()
  @IsString({ message: 'La división debe ser texto' })
  @MaxLength(10, { message: 'La división no puede superar los 10 caracteres' })
  division?: string;
}

export class CrearBorradorDocumentoDto {
  @ApiProperty({ description: 'Título del documento', minLength: 3, maxLength: 200 })
  @IsString({ message: 'El título debe ser texto' })
  @Length(3, 200, { message: 'El título debe tener entre 3 y 200 caracteres' })
  titulo!: string;

  @ApiPropertyOptional({ description: 'Descripción opcional del documento', maxLength: 1000 })
  @IsOptional()
  @IsString({ message: 'La descripción debe ser texto' })
  @MaxLength(1000, { message: 'La descripción no puede superar los 1000 caracteres' })
  descripcion?: string;

  @ApiProperty({ description: 'ID de la escuela', format: 'uuid' })
  @IsUUID('4', { message: 'La escuela seleccionada no es válida' })
  escuelaId!: string;

  @ApiProperty({ description: 'Tipo de documento', enum: DocumentType })
  @IsEnum(DocumentType, { message: 'El tipo de documento no es válido' })
  tipo!: DocumentType;

  @ApiProperty({ description: 'IDs de materias asociadas', type: [String] })
  @IsArray({ message: 'Las materias deben enviarse como una lista' })
  @ArrayMinSize(1, { message: 'Debés seleccionar al menos una materia' })
  @IsUUID('4', { each: true, message: 'Una de las materias seleccionadas no es válida' })
  materiaIds!: string[];

  @ApiProperty({ description: 'Cursos a los que aplica el documento', type: [CursoBorradorDto] })
  @IsArray({ message: 'Los cursos deben enviarse como una lista' })
  @ArrayMinSize(1, { message: 'Debés indicar al menos un curso' })
  @ValidateNested({ each: true })
  @Type(() => CursoBorradorDto)
  cursos!: CursoBorradorDto[];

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

  @ApiProperty({ description: 'Declaración de material de cátedra', example: true })
  @IsBoolean({ message: 'La declaración de cátedra debe ser verdadera o falsa' })
  @Equals(true, { message: 'Debés confirmar que el material es de cátedra y no contiene datos personales' })
  declaracionCatedra!: boolean;

  @ApiProperty({ description: 'Archivos a subir', type: [ArchivoBorradorDto] })
  @IsArray({ message: 'Los archivos deben enviarse como una lista' })
  @ArrayMinSize(1, { message: 'Debés adjuntar al menos un archivo' })
  @ArrayMaxSize(10, { message: 'Podés adjuntar hasta 10 archivos por documento' })
  @ValidateNested({ each: true })
  @Type(() => ArchivoBorradorDto)
  archivos!: ArchivoBorradorDto[];
}
