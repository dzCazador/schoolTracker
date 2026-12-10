import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { Prisma, type DocumentFile } from '@prisma/client';
import { construirSearchText, recalcularSearchTextPorDocumentoId } from '../common/document-search-text.js';
import {
  calcularSha256Hex,
  esMimePermitido,
  esSha256Hex,
  extensionParaMime,
  normalizarMime,
  normalizarSha256,
  validarFirmaArchivo,
} from '../common/file-signature.js';
import { normalizarTexto } from '../common/normalizacion.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { STORAGE_PORT } from '../storage/storage-port.js';
import type { StoragePort } from '../storage/storage-port.js';
import type { BuscarDocumentosDto } from './dto/buscar-documentos.dto.js';
import type { CrearBorradorDocumentoDto } from './dto/crear-borrador-documento.dto.js';
import type { ActualizarDocumentoDto } from './dto/actualizar-documento.dto.js';

const DOCUMENTO_RESUMEN_SELECT = {
  id: true,
  titulo: true,
  descripcion: true,
  tipo: true,
  estado: true,
  updatedAt: true,
  searchText: true,
  escuela: { select: { id: true, nombre: true, sigla: true } },
  materias: {
    select: { materia: { select: { id: true, nombre: true } } },
    orderBy: { materia: { nombre: 'asc' as const } },
  },
  profesores: {
    select: { profesor: { select: { id: true, apellido: true, nombre: true } } },
    orderBy: { profesor: { apellido: 'asc' as const } },
  },
  cursos: {
    select: { anioLectivo: true, anioCursada: true, division: true },
    orderBy: [{ anioLectivo: 'desc' as const }, { anioCursada: 'asc' as const }, { division: 'asc' as const }],
  },
  _count: { select: { archivos: true } },
} satisfies Prisma.DocumentSelect;

type DocumentoResumenRow = Prisma.DocumentGetPayload<{ select: typeof DOCUMENTO_RESUMEN_SELECT }>;

const DOCUMENTO_DETALLE_SELECT = {
  id: true,
  titulo: true,
  descripcion: true,
  tipo: true,
  estado: true,
  declaracionCatedra: true,
  palabrasClave: true,
  escuelaId: true,
  creadoPorId: true,
  actualizadoPorId: true,
  createdAt: true,
  updatedAt: true,
  escuela: { select: { id: true, nombre: true, sigla: true, activa: true } },
  materias: {
    select: { materia: { select: { id: true, nombre: true, pendienteRevision: true } } },
    orderBy: { materia: { nombre: 'asc' as const } },
  },
  profesores: {
    select: { profesor: { select: { id: true, apellido: true, nombre: true, pendienteRevision: true } } },
    orderBy: { profesor: { apellido: 'asc' as const } },
  },
  cursos: {
    select: { id: true, anioLectivo: true, anioCursada: true, division: true },
    orderBy: [{ anioLectivo: 'desc' as const }, { anioCursada: 'asc' as const }, { division: 'asc' as const }],
  },
  archivos: {
    select: {
      id: true,
      nombreOriginal: true,
      mimeType: true,
      tamanioBytes: true,
      sha256: true,
      orden: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { orden: 'asc' as const },
  },
} satisfies Prisma.DocumentSelect;

type DocumentoDetalleRow = Prisma.DocumentGetPayload<{ select: typeof DOCUMENTO_DETALLE_SELECT }>;

type DbClient = PrismaService | Prisma.TransactionClient;

interface CursoNormalizado {
  anioLectivo: number;
  anioCursada: string | null;
  division: string | null;
}

interface ArchivoNormalizado {
  nombreOriginal: string;
  tamanioBytes: number;
  mimeType: string;
  sha256: string;
  extension: string;
}

export interface DocumentoResumen {
  id: string;
  titulo: string;
  descripcion: string | null;
  tipo: string;
  estado: string;
  escuela: { id: string; nombre: string; sigla: string };
  materias: Array<{ id: string; nombre: string }>;
  profesores: Array<{ id: string; apellido: string; nombre: string | null }>;
  cursos: Array<{ anioLectivo: number; anioCursada: string | null; division: string | null }>;
  updatedAt: Date;
  archivosCount: number;
}

@Injectable()
export class DocumentosService {
  private readonly uploadMaxBytes: number;
  private readonly signedUrlTtlSec: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(STORAGE_PORT) private readonly storage: StoragePort,
  ) {
    this.uploadMaxBytes = this.config.get<number>('UPLOAD_MAX_MB', 50) * 1024 * 1024;
    this.signedUrlTtlSec = this.config.get<number>('SIGNED_URL_TTL_SEC', 300);
  }

  async buscar(dto: BuscarDocumentosDto) {
    const tokens = this.tokenizar(dto.q);
    const limit = this.resolverLimit(dto.limit, tokens);
    const offset = dto.offset ?? 0;
    const cursoWhere = this.construirFiltroCursos(dto);

    const cursoEnTexto = cursoWhere ? null : this.detectarCursoEnTexto(tokens);
    if (cursoEnTexto) {
      return this.buscarRecientes(limit, offset, cursoEnTexto);
    }

    if (tokens.length === 0) {
      return this.buscarRecientes(limit, offset, cursoWhere);
    }

    return this.buscarPorTokens(tokens, limit, offset, cursoWhere);
  }

  /**
   * "2 a", "2a" or "2° A" in the free-text box narrows to that curso and división.
   * Without this, single-character tokens match almost every document.
   */
  private detectarCursoEnTexto(tokens: string[]): Prisma.DocumentCourseWhereInput | null {
    if (tokens.length === 0 || tokens.length > 2) return null;
    const unido = tokens.join('');
    const match = /^([1-6])([a-f])$/.exec(unido);
    if (!match) return null;

    return {
      anioCursada: match[1],
      OR: [{ division: match[2].toUpperCase() }, { division: null }],
    };
  }

  private construirFiltroCursos(dto: BuscarDocumentosDto): Prisma.DocumentCourseWhereInput | null {
    const anioLectivo = dto.anioLectivo;
    const curso = dto.curso?.trim() || undefined;
    const division = dto.division?.trim().toUpperCase() || undefined;

    if (division && !curso) {
      throw new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'La división requiere indicar el curso',
      });
    }

    if (anioLectivo === undefined && !curso && !division) {
      return null;
    }

    const where: Prisma.DocumentCourseWhereInput = {};
    if (anioLectivo !== undefined) {
      where.anioLectivo = anioLectivo;
    }
    if (curso) {
      where.anioCursada = curso;
    }
    if (division) {
      where.OR = [{ division }, { division: null }];
    }

    return where;
  }

  async crearBorrador(dto: CrearBorradorDocumentoDto, actorId: string) {
    const titulo = this.normalizarTitulo(dto.titulo);
    const descripcion = this.normalizarDescripcion(dto.descripcion);
    const cursos = this.normalizarCursos(dto.cursos);
    const materiaIds = this.normalizarIds(dto.materiaIds, 'materias');
    const profesorIds = this.normalizarIds(dto.profesorIds ?? [], 'profesores');
    const palabrasClave = this.normalizarPalabrasClave(dto.palabrasClave);
    const archivos = this.normalizarArchivos(dto.archivos);

    await this.validarReferencias(materiaIds, profesorIds, dto.escuelaId);
    await this.validarDuplicadosSha256(archivos.map((a) => a.sha256));

    const documentoId = randomUUID();
    const archivosConId = archivos.map((archivo, orden) => ({
      ...archivo,
      id: randomUUID(),
      orden,
      claveStorage: `docs/${documentoId}/${randomUUID()}.${archivo.extension}`,
    }));

    const creado = await this.prisma.$transaction(async (tx) => {
      const escuela = await tx.school.findUnique({
        where: { id: dto.escuelaId },
        select: { id: true, nombre: true, sigla: true },
      });
      if (!escuela) {
        throw new NotFoundException({ code: 'NOT_FOUND', message: 'La escuela seleccionada no existe' });
      }

      const materias = await tx.subject.findMany({
        where: { id: { in: materiaIds } },
        select: { id: true, nombre: true },
      });
      const profesores = profesorIds.length > 0
        ? await tx.teacher.findMany({
            where: { id: { in: profesorIds } },
            select: { id: true, apellido: true, nombre: true },
          })
        : [];

      const searchText = construirSearchText({
        titulo,
        descripcion,
        tipo: dto.tipo,
        escuela,
        materias,
        profesores,
        cursos,
        archivos: archivosConId.map((a) => ({ nombreOriginal: a.nombreOriginal })),
        palabrasClave,
      });

      const documento = await tx.document.create({
        data: {
          id: documentoId,
          titulo,
          descripcion,
          escuelaId: dto.escuelaId,
          tipo: dto.tipo,
          estado: 'PENDIENTE_CARGA',
          declaracionCatedra: true,
          palabrasClave,
          searchText,
          creadoPorId: actorId,
          actualizadoPorId: actorId,
          materias: { create: materiaIds.map((materiaId) => ({ materiaId })) },
          profesores: { create: profesorIds.map((profesorId) => ({ profesorId })) },
          cursos: {
            create: cursos.map((curso) => ({
              anioLectivo: curso.anioLectivo,
              anioCursada: curso.anioCursada,
              division: curso.division,
            })),
          },
          archivos: {
            create: archivosConId.map((archivo) => ({
              id: archivo.id,
              nombreOriginal: archivo.nombreOriginal,
              claveStorage: archivo.claveStorage,
              proveedorStorage: 'SUPABASE',
              mimeType: archivo.mimeType,
              tamanioBytes: archivo.tamanioBytes,
              sha256: archivo.sha256,
              documentoEliminado: false,
              orden: archivo.orden,
            })),
          },
        },
        select: { id: true },
      });

      await tx.auditLog.create({
        data: {
          usuarioId: actorId,
          accion: 'CREAR',
          entidad: 'Document',
          entidadId: documento.id,
          detalle: {
            estado: 'PENDIENTE_CARGA',
            tipo: dto.tipo,
            escuelaId: dto.escuelaId,
            cantidadArchivos: archivosConId.length,
            materiaIds,
            profesorIds,
            cursos: cursos.map((curso) => ({
              anioLectivo: curso.anioLectivo,
              anioCursada: curso.anioCursada,
              division: curso.division,
            })),
          } as Prisma.InputJsonValue,
        },
      });

      return { documentoId: documento.id, archivos: archivosConId };
    }).catch((error) => this.manejarErrorPrisma(error));

    const archivosRespuesta = await Promise.all(creado.archivos.map(async (archivo) => {
      const signed = await this.storage.createSignedUploadUrl(archivo.claveStorage, 600);
      return {
        archivoId: archivo.id,
        claveStorage: archivo.claveStorage,
        uploadUrl: signed.uploadUrl,
        token: signed.token,
        expiresAt: signed.expiresAt,
      };
    }));

    return {
      documentoId: creado.documentoId,
      archivos: archivosRespuesta,
    };
  }
  async confirmar(id: string, actor: { sub: string; rol: 'ADMIN' | 'PROFESOR' }) {
    const documento = await this.prisma.document.findUnique({
      where: { id },
      include: {
        archivos: { orderBy: { orden: 'asc' } },
      },
    });

    if (!documento) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Documento no encontrado' });
    }
    if (documento.estado === 'ELIMINADO') {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Documento no encontrado' });
    }
    if (documento.estado !== 'PENDIENTE_CARGA') {
      throw new ConflictException({ code: 'INVALID_STATE', message: 'Solo se puede confirmar un documento pendiente de carga' });
    }
    if (actor.rol === 'PROFESOR' && documento.creadoPorId !== actor.sub) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Solo podés confirmar borradores que creaste',
      });
    }
    if (documento.archivos.length === 0) {
      throw new UnprocessableEntityException({ code: 'UPLOAD_INCOMPLETE', message: 'El documento no tiene archivos para confirmar' });
    }

    for (const archivo of documento.archivos) {
      await this.verificarArchivoSubido(documento.id, archivo);
    }

    const confirmado = await this.prisma.$transaction(async (tx) => {
      // Re-check duplicates inside tx to reduce race window.
      for (const archivo of documento.archivos) {
        const duplicado = await tx.documentFile.findFirst({
          where: {
            sha256: archivo.sha256,
            documentoEliminado: false,
            NOT: { documentoId: documento.id },
          },
          select: { documentoId: true },
        });
        if (duplicado) {
          throw new ConflictException({
            code: 'DUPLICATE_FILE',
            message: 'El archivo ya existe en otro documento',
            existenteDocumentoId: duplicado.documentoId,
          });
        }
      }

      await tx.documentFile.updateMany({
        where: { documentoId: documento.id },
        data: { documentoEliminado: false },
      });

      await tx.document.update({
        where: { id: documento.id },
        data: {
          estado: 'ACTIVO',
          actualizadoPorId: actor.sub,
        },
      });

      const searchText = await this.construirSearchTextDeDocumento(tx, documento.id);
      await tx.document.update({
        where: { id: documento.id },
        data: { searchText },
      });

      await tx.auditLog.create({
        data: {
          usuarioId: actor.sub,
          accion: 'MODIFICAR',
          entidad: 'Document',
          entidadId: documento.id,
          detalle: {
            antes: { estado: documento.estado },
            despues: { estado: 'ACTIVO' },
            accion: 'CONFIRMAR_CARGA',
          },
        },
      });

      return tx.document.findUnique({
        where: { id: documento.id },
        select: DOCUMENTO_DETALLE_SELECT,
      });
    }).catch((error) => this.manejarErrorPrisma(error));

    if (!confirmado) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Documento no encontrado' });
    }

    return this.aDetalle(confirmado);
  }

  async obtenerPorId(id: string) {
    const documento = await this.prisma.document.findUnique({
      where: { id },
      select: DOCUMENTO_DETALLE_SELECT,
    });

    if (!documento || documento.estado === 'ELIMINADO') {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'El recurso no existe o está eliminado' });
    }

    return this.aDetalle(documento);
  }

  async generarUrlDescarga(
    documentoId: string,
    archivoId: string,
    actorId: string,
    actorRol: 'ADMIN' | 'PROFESOR' = 'PROFESOR',
  ) {
    const documento = await this.prisma.document.findUnique({
      where: { id: documentoId },
      select: {
        id: true,
        estado: true,
        titulo: true,
        archivos: {
          where: { id: archivoId },
          select: {
            id: true,
            nombreOriginal: true,
            mimeType: true,
            tamanioBytes: true,
            claveStorage: true,
            documentoEliminado: true,
          },
        },
      },
    });

    if (!documento || documento.estado === 'ELIMINADO') {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'El recurso no existe o está eliminado' });
    }
    // Pending documents are reviewed by the ADMIN before publication; PROFESOR sees only ACTIVO.
    const admitePendiente = documento.estado === 'EN_REVISION' && actorRol === 'ADMIN';
    if (documento.estado !== 'ACTIVO' && !admitePendiente) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'El recurso no existe o está eliminado' });
    }

    const archivo = documento.archivos[0];
    if (!archivo || archivo.documentoEliminado) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'El archivo no existe o fue eliminado' });
    }

    const signed = await this.storage.createSignedDownloadUrl(archivo.claveStorage, this.signedUrlTtlSec);

    await this.prisma.auditLog.create({
      data: {
        usuarioId: actorId,
        accion: 'DESCARGAR',
        entidad: 'DocumentFile',
        entidadId: archivo.id,
        detalle: {
          documentoId: documento.id,
          archivoId: archivo.id,
          nombreOriginal: archivo.nombreOriginal,
        },
      },
    });

    return {
      documentoId: documento.id,
      archivoId: archivo.id,
      nombreOriginal: archivo.nombreOriginal,
      mimeType: archivo.mimeType,
      tamanioBytes: archivo.tamanioBytes,
      url: signed.downloadUrl,
      expiresAt: signed.expiresAt,
    };
  }

  async actualizar(id: string, dto: ActualizarDocumentoDto, actorId: string) {
    const hayCambios = dto.titulo !== undefined
      || dto.descripcion !== undefined
      || dto.tipo !== undefined
      || dto.materiaIds !== undefined
      || dto.cursos !== undefined
      || dto.profesorIds !== undefined
      || dto.palabrasClave !== undefined
      || dto.escuelaId !== undefined;

    if (!hayCambios) {
      throw new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'Debés indicar al menos un campo para actualizar',
      });
    }

    const existente = await this.prisma.document.findUnique({
      where: { id },
      select: {
        ...DOCUMENTO_DETALLE_SELECT,
        materias: { select: { materiaId: true } },
        profesores: { select: { profesorId: true } },
        cursos: { select: { anioLectivo: true, anioCursada: true, division: true } },
      },
    });

    if (!existente || existente.estado === 'ELIMINADO') {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'El recurso no existe o está eliminado' });
    }

    const titulo = dto.titulo !== undefined ? this.normalizarTitulo(dto.titulo) : existente.titulo;
    const descripcion = dto.descripcion !== undefined
      ? this.normalizarDescripcion(dto.descripcion)
      : existente.descripcion;
    const tipo = dto.tipo ?? existente.tipo;
    const escuelaId = dto.escuelaId ?? existente.escuelaId;
    const materiaIds = dto.materiaIds !== undefined
      ? this.normalizarIds(dto.materiaIds, 'materias')
      : existente.materias.map((m) => m.materiaId);
    const profesorIds = dto.profesorIds !== undefined
      ? this.normalizarIds(dto.profesorIds, 'profesores')
      : existente.profesores.map((p) => p.profesorId);
    const palabrasClave = dto.palabrasClave !== undefined
      ? this.normalizarPalabrasClave(dto.palabrasClave)
      : existente.palabrasClave;
    const cursos = dto.cursos !== undefined
      ? this.normalizarCursos(dto.cursos)
      : existente.cursos.map((c) => ({ anioLectivo: c.anioLectivo, anioCursada: c.anioCursada, division: c.division }));

    await this.validarReferencias(materiaIds, profesorIds, escuelaId);

    const actualizado = await this.prisma.$transaction(async (tx) => {
      if (dto.materiaIds !== undefined) {
        await tx.documentSubject.deleteMany({ where: { documentoId: id } });
      }
      if (dto.profesorIds !== undefined) {
        await tx.documentTeacher.deleteMany({ where: { documentoId: id } });
      }
      if (dto.cursos !== undefined) {
        await tx.documentCourse.deleteMany({ where: { documentoId: id } });
      }

      await tx.document.update({
        where: { id },
        data: {
          titulo,
          descripcion,
          tipo,
          escuelaId,
          palabrasClave,
          actualizadoPorId: actorId,
          ...(dto.materiaIds !== undefined
            ? { materias: { create: materiaIds.map((materiaId) => ({ materiaId })) } }
            : {}),
          ...(dto.profesorIds !== undefined
            ? { profesores: { create: profesorIds.map((profesorId) => ({ profesorId })) } }
            : {}),
          ...(dto.cursos !== undefined
            ? {
                cursos: {
                  create: cursos.map((curso) => ({
                    anioLectivo: curso.anioLectivo,
                    anioCursada: curso.anioCursada,
                    division: curso.division,
                  })),
                },
              }
            : {}),
        },
      });

      await recalcularSearchTextPorDocumentoId(tx, id);
      const documento = await tx.document.findUnique({
        where: { id },
        select: DOCUMENTO_DETALLE_SELECT,
      });

      await tx.auditLog.create({
        data: {
          usuarioId: actorId,
          accion: 'MODIFICAR',
          entidad: 'Document',
          entidadId: id,
          detalle: {
            antes: {
              titulo: existente.titulo,
              descripcion: existente.descripcion,
              tipo: existente.tipo,
              escuelaId: existente.escuelaId,
              materiaIds: existente.materias.map((m) => m.materiaId),
              profesorIds: existente.profesores.map((p) => p.profesorId),
              cursos: existente.cursos.map((c) => ({
                anioLectivo: c.anioLectivo,
                anioCursada: c.anioCursada,
                division: c.division,
              })),
              palabrasClave: existente.palabrasClave,
            },
            despues: {
              titulo,
              descripcion,
              tipo,
              escuelaId,
              materiaIds,
              profesorIds,
              cursos,
              palabrasClave,
            },
          } as unknown as Prisma.InputJsonValue,
        },
      });

      return documento;
    }).catch((error) => this.manejarErrorPrisma(error));

    if (!actualizado) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'El recurso no existe o está eliminado' });
    }

    return this.aDetalle(actualizado);
  }

  async marcarRevision(id: string, actorId: string, motivo?: string) {
    const documento = await this.prisma.document.findUnique({
      where: { id },
      select: { id: true, estado: true },
    });

    if (!documento || documento.estado === 'ELIMINADO') {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'El recurso no existe o está eliminado' });
    }

    if (documento.estado === 'EN_REVISION') {
      return this.obtenerPorId(id);
    }

    const actualizado = await this.prisma.$transaction(async (tx) => {
      await tx.document.update({
        where: { id },
        data: { estado: 'EN_REVISION', actualizadoPorId: actorId },
      });

      await tx.auditLog.create({
        data: {
          usuarioId: actorId,
          accion: 'MODIFICAR',
          entidad: 'Document',
          entidadId: id,
          detalle: {
            antes: { estado: documento.estado },
            despues: { estado: 'EN_REVISION' },
            motivo: motivo?.trim() || null,
            accion: 'MARCAR_REVISION',
          } as Prisma.InputJsonValue,
        },
      });

      return tx.document.findUnique({
        where: { id },
        select: DOCUMENTO_DETALLE_SELECT,
      });
    }).catch((error) => this.manejarErrorPrisma(error));

    if (!actualizado) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'El recurso no existe o está eliminado' });
    }

    return this.aDetalle(actualizado);
  }

  async publicar(id: string, actorId: string) {
    const documento = await this.prisma.document.findUnique({
      where: { id },
      select: { id: true, estado: true },
    });

    if (!documento || documento.estado === 'ELIMINADO') {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'El recurso no existe o está eliminado' });
    }

    if (documento.estado === 'ACTIVO') {
      return this.obtenerPorId(id);
    }

    if (documento.estado !== 'EN_REVISION') {
      throw new ConflictException({
        code: 'INVALID_STATE',
        message: 'Solo se puede publicar un documento en revisión',
      });
    }

    const actualizado = await this.prisma.$transaction(async (tx) => {
      await tx.document.update({
        where: { id },
        data: { estado: 'ACTIVO', actualizadoPorId: actorId },
      });

      await recalcularSearchTextPorDocumentoId(tx, id);

      await tx.auditLog.create({
        data: {
          usuarioId: actorId,
          accion: 'MODIFICAR',
          entidad: 'Document',
          entidadId: id,
          detalle: {
            antes: { estado: documento.estado },
            despues: { estado: 'ACTIVO' },
            accion: 'PUBLICAR',
          } as Prisma.InputJsonValue,
        },
      });

      return tx.document.findUnique({
        where: { id },
        select: DOCUMENTO_DETALLE_SELECT,
      });
    }).catch((error) => this.manejarErrorPrisma(error));

    if (!actualizado) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'El recurso no existe o está eliminado' });
    }

    return this.aDetalle(actualizado);
  }

  async eliminar(id: string, actorId: string) {
    const documento = await this.prisma.document.findUnique({
      where: { id },
      select: { id: true, estado: true },
    });

    if (!documento) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'El recurso no existe o está eliminado' });
    }

    if (documento.estado === 'ELIMINADO') {
      return { id: documento.id, estado: 'ELIMINADO' as const };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.document.update({
        where: { id },
        data: { estado: 'ELIMINADO', actualizadoPorId: actorId },
      });

      await tx.documentFile.updateMany({
        where: { documentoId: id },
        data: { documentoEliminado: true },
      });

      await tx.auditLog.create({
        data: {
          usuarioId: actorId,
          accion: 'ELIMINAR',
          entidad: 'Document',
          entidadId: id,
          detalle: {
            antes: { estado: documento.estado },
            despues: { estado: 'ELIMINADO' },
          } as Prisma.InputJsonValue,
        },
      });
    }).catch((error) => this.manejarErrorPrisma(error));

    return { id, estado: 'ELIMINADO' as const };
  }

  async fusionar(origenId: string, destinoId: string, actorId: string) {
    if (origenId === destinoId) {
      throw new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'El documento de origen y destino deben ser distintos',
      });
    }

    const [origen, destino] = await Promise.all([
      this.prisma.document.findUnique({
        where: { id: origenId },
        select: { id: true, estado: true, titulo: true },
      }),
      this.prisma.document.findUnique({
        where: { id: destinoId },
        select: { id: true, estado: true, titulo: true },
      }),
    ]);

    if (!origen) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Documento de origen no encontrado' });
    }
    if (!destino) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Documento de destino no encontrado' });
    }
    if (origen.estado === 'ELIMINADO') {
      throw new ConflictException({ code: 'VALIDATION_FAILED', message: 'El documento de origen está eliminado' });
    }
    if (destino.estado === 'ELIMINADO') {
      throw new ConflictException({ code: 'VALIDATION_FAILED', message: 'El documento de destino está eliminado' });
    }

    return this.prisma.$transaction(async (tx) => {
      const [archivosOrigen, archivosDestino, materiasOrigen, materiasDestino, profesoresOrigen, profesoresDestino, cursosOrigen, cursosDestino] = await Promise.all([
        tx.documentFile.findMany({
          where: { documentoId: origenId },
          select: { id: true, sha256: true, documentoEliminado: true },
          orderBy: { orden: 'asc' },
        }),
        tx.documentFile.findMany({
          where: { documentoId: destinoId, documentoEliminado: false },
          select: { sha256: true, orden: true },
        }),
        tx.documentSubject.findMany({ where: { documentoId: origenId }, select: { materiaId: true } }),
        tx.documentSubject.findMany({ where: { documentoId: destinoId }, select: { materiaId: true } }),
        tx.documentTeacher.findMany({ where: { documentoId: origenId }, select: { profesorId: true } }),
        tx.documentTeacher.findMany({ where: { documentoId: destinoId }, select: { profesorId: true } }),
        tx.documentCourse.findMany({
          where: { documentoId: origenId },
          select: { anioLectivo: true, anioCursada: true, division: true },
        }),
        tx.documentCourse.findMany({
          where: { documentoId: destinoId },
          select: { anioLectivo: true, anioCursada: true, division: true },
        }),
      ]);

      const destinoSha = new Set(archivosDestino.map((a) => a.sha256));
      let maxOrden = archivosDestino.reduce((max, a) => Math.max(max, a.orden), -1);
      let archivosMovidos = 0;
      let archivosDuplicados = 0;

      for (const archivo of archivosOrigen) {
        if (archivo.documentoEliminado) {
          continue;
        }
        if (destinoSha.has(archivo.sha256)) {
          await tx.documentFile.update({
            where: { id: archivo.id },
            data: { documentoEliminado: true },
          });
          archivosDuplicados += 1;
          continue;
        }
        maxOrden += 1;
        await tx.documentFile.update({
          where: { id: archivo.id },
          data: { documentoId: destinoId, orden: maxOrden, documentoEliminado: false },
        });
        destinoSha.add(archivo.sha256);
        archivosMovidos += 1;
      }

      const destinoMateriaIds = new Set(materiasDestino.map((m) => m.materiaId));
      const materiasMover = materiasOrigen.filter((m) => !destinoMateriaIds.has(m.materiaId));
      const materiasDuplicadas = materiasOrigen.filter((m) => destinoMateriaIds.has(m.materiaId));
      if (materiasMover.length > 0) {
        await tx.documentSubject.createMany({
          data: materiasMover.map((m) => ({ documentoId: destinoId, materiaId: m.materiaId })),
          skipDuplicates: true,
        });
      }
      if (materiasOrigen.length > 0) {
        await tx.documentSubject.deleteMany({ where: { documentoId: origenId } });
      }

      const destinoProfesorIds = new Set(profesoresDestino.map((p) => p.profesorId));
      const profesoresMover = profesoresOrigen.filter((p) => !destinoProfesorIds.has(p.profesorId));
      const profesoresDuplicados = profesoresOrigen.filter((p) => destinoProfesorIds.has(p.profesorId));
      if (profesoresMover.length > 0) {
        await tx.documentTeacher.createMany({
          data: profesoresMover.map((p) => ({ documentoId: destinoId, profesorId: p.profesorId })),
          skipDuplicates: true,
        });
      }
      if (profesoresOrigen.length > 0) {
        await tx.documentTeacher.deleteMany({ where: { documentoId: origenId } });
      }

      const cursoClave = (c: { anioLectivo: number; anioCursada: string | null; division: string | null }) =>
        `${c.anioLectivo}|${c.anioCursada ?? ''}|${c.division ?? ''}`;
      const destinoCursoKeys = new Set(cursosDestino.map(cursoClave));
      const cursosMover = cursosOrigen.filter((c) => !destinoCursoKeys.has(cursoClave(c)));
      const cursosDuplicados = cursosOrigen.filter((c) => destinoCursoKeys.has(cursoClave(c)));
      if (cursosMover.length > 0) {
        await tx.documentCourse.createMany({
          data: cursosMover.map((c) => ({
            documentoId: destinoId,
            anioLectivo: c.anioLectivo,
            anioCursada: c.anioCursada,
            division: c.division,
          })),
        });
      }
      if (cursosOrigen.length > 0) {
        await tx.documentCourse.deleteMany({ where: { documentoId: origenId } });
      }

      await tx.document.update({
        where: { id: origenId },
        data: { estado: 'ELIMINADO', actualizadoPorId: actorId },
      });
      await tx.documentFile.updateMany({
        where: { documentoId: origenId },
        data: { documentoEliminado: true },
      });

      await tx.document.update({
        where: { id: destinoId },
        data: { actualizadoPorId: actorId },
      });

      const searchText = await this.construirSearchTextDeDocumento(tx, destinoId);
      await tx.document.update({
        where: { id: destinoId },
        data: { searchText },
      });

      await tx.auditLog.create({
        data: {
          usuarioId: actorId,
          accion: 'FUSIONAR',
          entidad: 'Document',
          entidadId: origenId,
          detalle: {
            origenId,
            destinoId,
            archivosMovidos,
            archivosDuplicados,
            materiasReasignadas: materiasMover.length,
            materiasDuplicadas: materiasDuplicadas.length,
            profesoresReasignados: profesoresMover.length,
            profesoresDuplicados: profesoresDuplicados.length,
            cursosReasignados: cursosMover.length,
            cursosDuplicados: cursosDuplicados.length,
          } as Prisma.InputJsonValue,
        },
      });

      return {
        origenId,
        destinoId,
        archivosMovidos,
        archivosDuplicados,
        materiasReasignadas: materiasMover.length,
        materiasDuplicadas: materiasDuplicadas.length,
        profesoresReasignados: profesoresMover.length,
        profesoresDuplicados: profesoresDuplicados.length,
        cursosReasignados: cursosMover.length,
        cursosDuplicados: cursosDuplicados.length,
      };
    }).catch((error) => this.manejarErrorPrisma(error));
  }

  async listarRevision() {
    const [documentos, materias, profesores] = await Promise.all([
      this.prisma.document.findMany({
        where: { estado: { in: ['EN_REVISION', 'ACTIVO'] } },
        select: {
          id: true,
          titulo: true,
          tipo: true,
          estado: true,
          updatedAt: true,
          escuela: { select: { id: true, nombre: true, sigla: true } },
          materias: {
            select: { materia: { select: { id: true, nombre: true } } },
            orderBy: { materia: { nombre: 'asc' as const } },
          },
          cursos: {
            select: { anioLectivo: true, anioCursada: true, division: true },
            orderBy: [{ anioLectivo: 'desc' as const }, { anioCursada: 'asc' as const }, { division: 'asc' as const }],
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      this.prisma.subject.findMany({
        where: { pendienteRevision: true, fusionadaEnId: null },
        select: { id: true, nombre: true, nombreNormalizado: true, pendienteRevision: true, createdAt: true, updatedAt: true },
        orderBy: { nombre: 'asc' },
      }),
      this.prisma.teacher.findMany({
        where: { pendienteRevision: true, fusionadaEnId: null },
        select: {
          id: true,
          nombre: true,
          apellido: true,
          nombreNormalizado: true,
          apellidoNormalizado: true,
          pendienteRevision: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: [{ apellido: 'asc' }, { nombre: 'asc' }],
      }),
    ]);

    return {
      documentos: documentos.map((d) => ({
        id: d.id,
        titulo: d.titulo,
        tipo: d.tipo,
        estado: d.estado,
        updatedAt: d.updatedAt,
        escuela: d.escuela,
        materias: d.materias.map((m) => m.materia),
        cursos: d.cursos,
      })),
      materias,
      profesores,
    };
  }
  private async verificarArchivoSubido(documentoId: string, archivo: DocumentFile): Promise<void> {
    let objeto: { bytes: Buffer; size: number };
    try {
      objeto = await this.storage.downloadObject(archivo.claveStorage);
    } catch (error) {
      if (error instanceof Error && /no existe/i.test(error.message)) {
        throw new UnprocessableEntityException({
          code: 'UPLOAD_INCOMPLETE',
          message: `Falta subir el archivo "${archivo.nombreOriginal}"`,
        });
      }
      throw error;
    }

    if (objeto.size !== archivo.tamanioBytes) {
      throw new UnprocessableEntityException({
        code: 'UPLOAD_INCOMPLETE',
        message: `El tamaño del archivo "${archivo.nombreOriginal}" no coincide con el declarado`,
      });
    }

    if (!validarFirmaArchivo(objeto.bytes, archivo.mimeType)) {
      throw new UnprocessableEntityException({
        code: 'SIGNATURE_MISMATCH',
        message: `La firma del archivo "${archivo.nombreOriginal}" no coincide con su tipo`,
      });
    }

    const sha256Real = calcularSha256Hex(objeto.bytes);
    if (sha256Real !== normalizarSha256(archivo.sha256)) {
      throw new UnprocessableEntityException({
        code: 'SIGNATURE_MISMATCH',
        message: `El contenido del archivo "${archivo.nombreOriginal}" no coincide con el hash declarado`,
      });
    }

    const duplicado = await this.prisma.documentFile.findFirst({
      where: {
        sha256: sha256Real,
        documentoEliminado: false,
        NOT: { documentoId },
      },
      select: { documentoId: true },
    });
    if (duplicado) {
      throw new ConflictException({
        code: 'DUPLICATE_FILE',
        message: 'El archivo ya existe en otro documento',
        existenteDocumentoId: duplicado.documentoId,
      });
    }
  }

  private async validarReferencias(materiaIds: string[], profesorIds: string[], escuelaId: string): Promise<void> {
    const escuela = await this.prisma.school.findUnique({
      where: { id: escuelaId },
      select: { id: true },
    });
    if (!escuela) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'La escuela seleccionada no existe' });
    }

    const materias = await this.prisma.subject.findMany({
      where: { id: { in: materiaIds } },
      select: { id: true },
    });
    if (materias.length !== materiaIds.length) {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'Una o más materias seleccionadas no existen' });
    }

    if (profesorIds.length > 0) {
      const profesores = await this.prisma.teacher.findMany({
        where: { id: { in: profesorIds } },
        select: { id: true },
      });
      if (profesores.length !== profesorIds.length) {
        throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'Uno o más profesores seleccionados no existen' });
      }
    }
  }

  private async validarDuplicadosSha256(sha256s: string[]): Promise<void> {
    if (sha256s.length === 0) return;
    const existente = await this.prisma.documentFile.findFirst({
      where: {
        sha256: { in: sha256s },
        documentoEliminado: false,
      },
      select: { documentoId: true, sha256: true },
    });
    if (existente) {
      throw new ConflictException({
        code: 'DUPLICATE_FILE',
        message: 'Uno de los archivos ya existe en la biblioteca',
        existenteDocumentoId: existente.documentoId,
      });
    }
  }

  private normalizarTitulo(titulo: string): string {
    const normalizado = titulo.trim().replace(/\s+/g, ' ');
    if (normalizado.length < 3 || normalizado.length > 200) {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'El título debe tener entre 3 y 200 caracteres' });
    }
    return normalizado;
  }

  private normalizarDescripcion(descripcion?: string): string | null {
    if (descripcion === undefined || descripcion === null) return null;
    const normalizado = descripcion.trim().replace(/\s+/g, ' ');
    if (!normalizado) return null;
    if (normalizado.length > 1000) {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'La descripción no puede superar los 1000 caracteres' });
    }
    return normalizado;
  }

  private normalizarPalabrasClave(palabrasClave?: string[]): string[] {
    if (!palabrasClave || palabrasClave.length === 0) return [];

    const vistas = new Set<string>();
    const resultado: string[] = [];

    for (const palabra of palabrasClave) {
      const normalizada = palabra.trim().replace(/\s+/g, ' ');
      if (!normalizada) continue;
      if (normalizada.length < 2 || normalizada.length > 60) {
        throw new BadRequestException({
          code: 'VALIDATION_FAILED',
          message: 'Cada palabra clave debe tener entre 2 y 60 caracteres',
        });
      }

      const clave = normalizada.toLocaleLowerCase('es-AR');
      if (vistas.has(clave)) continue;
      vistas.add(clave);
      resultado.push(normalizada);
    }

    if (resultado.length > 15) {
      throw new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'Podés cargar hasta 15 palabras clave',
      });
    }

    return resultado;
  }
  private normalizarCursos(cursos: Array<{ anioLectivo: number; anioCursada?: string; division?: string }>): CursoNormalizado[] {
    const anioMaximo = new Date().getFullYear() + 1;
    const normalizados = cursos.map((curso) => {
      if (!Number.isInteger(curso.anioLectivo) || curso.anioLectivo < 2000 || curso.anioLectivo > anioMaximo) {
        throw new BadRequestException({
          code: 'VALIDATION_FAILED',
          message: `El año lectivo debe estar entre 2000 y ${anioMaximo}`,
        });
      }
      const anioCursada = curso.anioCursada?.trim() || null;
      if (anioCursada && !/^[1-6]$/.test(anioCursada)) {
        throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'El año de cursada debe ser un valor entre 1 y 6' });
      }
      const divisionRaw = curso.division?.trim() || null;
      const division = divisionRaw ? divisionRaw.toUpperCase() : null;
      if (division && division.length > 10) {
        throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'La división no puede superar los 10 caracteres' });
      }
      if (division && !anioCursada) {
        throw new BadRequestException({
          code: 'VALIDATION_FAILED',
          message: 'La división requiere indicar el año de cursada',
        });
      }
      return { anioLectivo: curso.anioLectivo, anioCursada, division };
    });

    const vistos = new Set<string>();
    for (const curso of normalizados) {
      const clave = `${curso.anioLectivo}|${curso.anioCursada ?? ''}|${curso.division ?? ''}`;
      if (vistos.has(clave)) {
        throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'No se pueden repetir cursos iguales en el documento' });
      }
      vistos.add(clave);
    }

    return normalizados;
  }

  private normalizarIds(ids: string[], campo: 'materias' | 'profesores'): string[] {
    const unicos = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
    if (campo === 'materias' && unicos.length === 0) {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'Debés seleccionar al menos una materia' });
    }
    return unicos;
  }

  private normalizarArchivos(archivos: CrearBorradorDocumentoDto['archivos']): ArchivoNormalizado[] {
    if (!archivos || archivos.length === 0) {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'Debés adjuntar al menos un archivo' });
    }
    if (archivos.length > 10) {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'Podés adjuntar hasta 10 archivos por documento' });
    }

    const hashes = new Set<string>();
    return archivos.map((archivo) => {
      const nombreOriginal = archivo.nombre.trim();
      if (!nombreOriginal) {
        throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'El nombre del archivo es obligatorio' });
      }

      const mimeType = normalizarMime(archivo.mimeType);
      if (!esMimePermitido(mimeType)) {
        throw new HttpException({
          code: 'UNSUPPORTED_TYPE',
          message: 'Solo se permiten archivos PDF, DOCX, JPG o PNG',
        }, 415);
      }

      if (!Number.isInteger(archivo.tamanioBytes) || archivo.tamanioBytes <= 0) {
        throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'El tamaño del archivo no es válido' });
      }
      if (archivo.tamanioBytes > this.uploadMaxBytes) {
        throw new HttpException({
          code: 'FILE_TOO_LARGE',
          message: `El archivo "${nombreOriginal}" supera el tamaño máximo permitido`,
        }, 413);
      }

      if (!esSha256Hex(archivo.sha256)) {
        throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'El hash SHA-256 del archivo no es válido' });
      }

      const sha256 = normalizarSha256(archivo.sha256);
      if (hashes.has(sha256)) {
        throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'No se puede subir el mismo archivo dos veces en el documento' });
      }
      hashes.add(sha256);

      return {
        nombreOriginal,
        tamanioBytes: archivo.tamanioBytes,
        mimeType,
        sha256,
        extension: extensionParaMime(mimeType),
      };
    });
  }
  private async construirSearchTextDeDocumento(db: DbClient, documentoId: string): Promise<string> {
    const row = await db.document.findUnique({
      where: { id: documentoId },
      select: {
        titulo: true,
        descripcion: true,
        tipo: true,
        palabrasClave: true,
        escuela: { select: { nombre: true, sigla: true } },
        materias: { select: { materia: { select: { nombre: true } } } },
        profesores: { select: { profesor: { select: { apellido: true, nombre: true } } } },
        cursos: { select: { anioLectivo: true, anioCursada: true, division: true } },
        archivos: { select: { nombreOriginal: true }, where: { documentoEliminado: false } },
      },
    });

    if (!row) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Documento no encontrado' });
    }

    return construirSearchText({
      titulo: row.titulo,
      descripcion: row.descripcion,
      tipo: row.tipo,
      escuela: row.escuela,
      materias: row.materias.map((m) => m.materia),
      profesores: row.profesores.map((p) => p.profesor),
      cursos: row.cursos,
      archivos: row.archivos,
      palabrasClave: row.palabrasClave,
    });
  }

  private aDetalle(row: DocumentoDetalleRow) {
    return {
      id: row.id,
      titulo: row.titulo,
      descripcion: row.descripcion,
      tipo: row.tipo,
      estado: row.estado,
      declaracionCatedra: row.declaracionCatedra,
      palabrasClave: row.palabrasClave,
      escuelaId: row.escuelaId,
      creadoPorId: row.creadoPorId,
      actualizadoPorId: row.actualizadoPorId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      escuela: row.escuela,
      materias: row.materias.map((m) => m.materia),
      profesores: row.profesores.map((p) => p.profesor),
      cursos: row.cursos,
      archivos: row.archivos.map((a) => ({
        id: a.id,
        nombreOriginal: a.nombreOriginal,
        mimeType: a.mimeType,
        tamanioBytes: a.tamanioBytes,
        sha256: a.sha256,
        orden: a.orden,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
      })),
    };
  }

  private manejarErrorPrisma(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const target = Array.isArray(error.meta?.target) ? (error.meta?.target as string[]) : [];
      if (target.includes('sha256')) {
        throw new ConflictException({
          code: 'DUPLICATE_FILE',
          message: 'Uno de los archivos ya existe en la biblioteca',
        });
      }
    }
    if (error instanceof HttpException) throw error;
    throw error;
  }

  private tokenizar(q?: string): string[] {
    if (!q) return [];
    const normalizado = normalizarTexto(q);
    if (!normalizado) return [];
    return normalizado.split(' ').filter(Boolean);
  }

  private resolverLimit(limitSolicitado: number, tokens: string[]): number {
    const base = limitSolicitado ?? 20;
    const acotado = Math.min(Math.max(base, 1), 50);
    if (tokens.length === 1 && tokens[0].length === 1) {
      return Math.min(acotado, 50);
    }
    return acotado;
  }

  private async buscarRecientes(limit: number, offset: number, cursoWhere?: Prisma.DocumentCourseWhereInput | null) {
    const where: Prisma.DocumentWhereInput = { estado: 'ACTIVO' };
    if (cursoWhere) {
      where.cursos = { some: cursoWhere };
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.document.count({ where }),
      this.prisma.document.findMany({
        where,
        select: DOCUMENTO_RESUMEN_SELECT,
        orderBy: { updatedAt: 'desc' },
        skip: offset,
        take: limit,
      }),
    ]);

    return {
      data: rows.map((row) => this.aResumen(row)),
      meta: { total, limit, offset },
    };
  }

  private async buscarPorTokens(tokens: string[], limit: number, offset: number, cursoWhere?: Prisma.DocumentCourseWhereInput | null) {
    const andConditions: Prisma.DocumentWhereInput[] = tokens.map((token) => ({ searchText: { contains: token } }));
    if (cursoWhere) {
      andConditions.push({ cursos: { some: cursoWhere } });
    }

    const where: Prisma.DocumentWhereInput = {
      estado: 'ACTIVO',
      AND: andConditions,
    };

    const rows = await this.prisma.document.findMany({
      where,
      select: DOCUMENTO_RESUMEN_SELECT,
    });

    const ordenados = rows
      .map((row) => ({ row, rank: this.calcularRank(row, tokens) }))
      .sort((a, b) => this.compararResultados(a, b))
      .map((entry) => entry.row);

    const total = ordenados.length;
    const page = ordenados.slice(offset, offset + limit).map((row) => this.aResumen(row));

    return {
      data: page,
      meta: { total, limit, offset },
    };
  }

  private calcularRank(row: DocumentoResumenRow, tokens: string[]): number {
    const primerToken = tokens[0];
    const titulo = normalizarTexto(row.titulo);

    if (titulo.startsWith(primerToken)) return 0;
    if (titulo.includes(primerToken)) return 1;

    const enMateriaOProfesor = row.materias.some((m) =>
      normalizarTexto(m.materia.nombre).includes(primerToken),
    ) || row.profesores.some((p) => {
      const nombre = normalizarTexto(`${p.profesor.apellido} ${p.profesor.nombre ?? ''}`);
      return nombre.includes(primerToken);
    });

    if (enMateriaOProfesor) return 2;
    return 3;
  }

  private compararResultados(
    a: { row: DocumentoResumenRow; rank: number },
    b: { row: DocumentoResumenRow; rank: number },
  ): number {
    if (a.rank !== b.rank) return a.rank - b.rank;

    const anioA = this.maxAnioLectivo(a.row);
    const anioB = this.maxAnioLectivo(b.row);
    if (anioA !== anioB) return anioB - anioA;

    return b.row.updatedAt.getTime() - a.row.updatedAt.getTime();
  }

  private maxAnioLectivo(row: DocumentoResumenRow): number {
    if (row.cursos.length === 0) return -1;
    return Math.max(...row.cursos.map((c) => c.anioLectivo));
  }

  private aResumen(row: DocumentoResumenRow): DocumentoResumen {
    return {
      id: row.id,
      titulo: row.titulo,
      descripcion: row.descripcion,
      tipo: row.tipo,
      estado: row.estado,
      escuela: row.escuela,
      materias: row.materias.map((m) => m.materia),
      profesores: row.profesores.map((p) => p.profesor),
      cursos: row.cursos.map((c) => ({
        anioLectivo: c.anioLectivo,
        anioCursada: c.anioCursada,
        division: c.division,
      })),
      updatedAt: row.updatedAt,
      archivosCount: row._count.archivos,
    };
  }
}
