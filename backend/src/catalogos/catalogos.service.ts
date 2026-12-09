import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { normalizarTexto } from '../common/normalizacion.js';
import {
  recalcularSearchTextPorMateriaId,
  recalcularSearchTextPorProfesorId,
} from '../common/document-search-text.js';
import type { CreateMateriaDto } from './dto/create-materia.dto.js';
import type { UpdateMateriaDto } from './dto/update-materia.dto.js';
import type { CreateProfesorDto } from './dto/create-profesor.dto.js';
import type { UpdateProfesorDto } from './dto/update-profesor.dto.js';

const MATERIA_SELECT = {
  id: true,
  nombre: true,
  nombreNormalizado: true,
  pendienteRevision: true,
  fusionadaEnId: true,
  createdAt: true,
  updatedAt: true,
} as const;

const PROFESOR_SELECT = {
  id: true,
  nombre: true,
  apellido: true,
  nombreNormalizado: true,
  apellidoNormalizado: true,
  pendienteRevision: true,
  fusionadaEnId: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class CatalogosService {
  constructor(private readonly prisma: PrismaService) {}

  async listarEscuelas() {
    return this.prisma.school.findMany({
      where: { activa: true },
      orderBy: { nombre: 'asc' },
      select: {
        id: true,
        nombre: true,
        sigla: true,
        activa: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async listarMaterias(q?: string) {
    const termino = this.normalizarBusqueda(q);
    return this.prisma.subject.findMany({
      where: {
        fusionadaEnId: null,
        ...(termino ? { nombreNormalizado: { contains: termino } } : {}),
      },
      orderBy: { nombre: 'asc' },
      select: MATERIA_SELECT,
    });
  }

  async crearMateria(dto: CreateMateriaDto, actorId: string, esAdmin: boolean) {
    const nombre = dto.nombre.trim();
    const nombreNormalizado = normalizarTexto(nombre);

    const existente = await this.prisma.subject.findUnique({
      where: { nombreNormalizado },
      select: MATERIA_SELECT,
    });
    if (existente) {
      throw new ConflictException({
        code: 'DUPLICATE_CATALOG',
        message: 'La materia ya existe',
        existenteId: existente.id,
      });
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const materia = await tx.subject.create({
          data: {
            nombre,
            nombreNormalizado,
            pendienteRevision: !esAdmin,
          },
          select: MATERIA_SELECT,
        });

        await tx.auditLog.create({
          data: {
            usuarioId: actorId,
            accion: 'CREAR',
            entidad: 'Subject',
            entidadId: materia.id,
            detalle: {
              nombre: materia.nombre,
              nombreNormalizado: materia.nombreNormalizado,
              pendienteRevision: materia.pendienteRevision,
            },
          },
        });

        return materia;
      });
    } catch (error) {
      this.manejarErrorPrisma(error, 'DUPLICATE_CATALOG', 'La materia ya existe');
    }
  }

  async actualizarMateria(id: string, dto: UpdateMateriaDto, actorId: string) {
    const existente = await this.obtenerMateriaActiva(id);
    const nombre = dto.nombre.trim();
    const nombreNormalizado = normalizarTexto(nombre);

    const duplicada = await this.prisma.subject.findFirst({
      where: { nombreNormalizado, NOT: { id } },
      select: { id: true },
    });
    if (duplicada) {
      throw new ConflictException({
        code: 'DUPLICATE_CATALOG',
        message: 'La materia ya existe',
        existenteId: duplicada.id,
      });
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const materia = await tx.subject.update({
          where: { id },
          data: {
            nombre,
            nombreNormalizado,
            pendienteRevision: false,
          },
          select: MATERIA_SELECT,
        });

        await tx.auditLog.create({
          data: {
            usuarioId: actorId,
            accion: 'MODIFICAR',
            entidad: 'Subject',
            entidadId: materia.id,
            detalle: {
              antes: { nombre: existente.nombre, pendienteRevision: existente.pendienteRevision },
              despues: { nombre: materia.nombre, pendienteRevision: materia.pendienteRevision },
            },
          },
        });

        await recalcularSearchTextPorMateriaId(tx, materia.id);

        return materia;
      });
    } catch (error) {
      this.manejarErrorPrisma(error, 'DUPLICATE_CATALOG', 'La materia ya existe');
    }
  }

  async fusionarMateria(origenId: string, destinoId: string, actorId: string) {
    if (origenId === destinoId) {
      throw new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'La materia de origen y destino deben ser distintas',
      });
    }

    const [origen, destino] = await Promise.all([
      this.prisma.subject.findUnique({ where: { id: origenId }, select: MATERIA_SELECT }),
      this.prisma.subject.findUnique({ where: { id: destinoId }, select: MATERIA_SELECT }),
    ]);

    if (!origen) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Materia de origen no encontrada' });
    }
    if (!destino) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Materia de destino no encontrada' });
    }
    if (origen.fusionadaEnId) {
      throw new ConflictException({
        code: 'VALIDATION_FAILED',
        message: 'La materia de origen ya fue fusionada',
      });
    }
    if (destino.fusionadaEnId) {
      throw new ConflictException({
        code: 'VALIDATION_FAILED',
        message: 'La materia de destino ya fue fusionada',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const relacionesOrigen = await tx.documentSubject.findMany({
        where: { materiaId: origenId },
        select: { documentoId: true },
      });
      const relacionesDestino = await tx.documentSubject.findMany({
        where: { materiaId: destinoId },
        select: { documentoId: true },
      });

      const destinoDocIds = new Set(relacionesDestino.map((r) => r.documentoId));
      const aMover = relacionesOrigen.filter((r) => !destinoDocIds.has(r.documentoId));
      const aEliminar = relacionesOrigen.filter((r) => destinoDocIds.has(r.documentoId));

      if (aMover.length > 0) {
        await tx.documentSubject.updateMany({
          where: {
            materiaId: origenId,
            documentoId: { in: aMover.map((r) => r.documentoId) },
          },
          data: { materiaId: destinoId },
        });
      }

      if (aEliminar.length > 0) {
        await tx.documentSubject.deleteMany({
          where: {
            materiaId: origenId,
            documentoId: { in: aEliminar.map((r) => r.documentoId) },
          },
        });
      }

      const materiaFusionada = await tx.subject.update({
        where: { id: origenId },
        data: { fusionadaEnId: destinoId, pendienteRevision: false },
        select: MATERIA_SELECT,
      });

      await tx.auditLog.create({
        data: {
          usuarioId: actorId,
          accion: 'FUSIONAR',
          entidad: 'Subject',
          entidadId: origenId,
          detalle: {
            origenId,
            destinoId,
            relacionesReasignadas: aMover.length,
            relacionesDuplicadasEliminadas: aEliminar.length,
          },
        },
      });

      await recalcularSearchTextPorMateriaId(tx, destinoId);

      return { origen: materiaFusionada, destinoId };
    });
  }

  async listarProfesores(q?: string) {
    const termino = this.normalizarBusqueda(q);
    return this.prisma.teacher.findMany({
      where: {
        fusionadaEnId: null,
        ...(termino
          ? {
              OR: [
                { apellidoNormalizado: { contains: termino } },
                { nombreNormalizado: { contains: termino } },
              ],
            }
          : {}),
      },
      orderBy: [{ apellido: 'asc' }, { nombre: 'asc' }],
      select: PROFESOR_SELECT,
    });
  }

  async crearProfesor(dto: CreateProfesorDto, actorId: string, esAdmin: boolean) {
    const apellido = dto.apellido.trim();
    const nombre = dto.nombre?.trim() || null;
    const apellidoNormalizado = normalizarTexto(apellido);
    const nombreNormalizado = nombre ? normalizarTexto(nombre) : '';

    const existente = await this.prisma.teacher.findUnique({
      where: {
        apellidoNormalizado_nombreNormalizado: {
          apellidoNormalizado,
          nombreNormalizado,
        },
      },
      select: PROFESOR_SELECT,
    });
    if (existente) {
      throw new ConflictException({
        code: 'DUPLICATE_CATALOG',
        message: 'El profesor ya existe',
        existenteId: existente.id,
      });
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const profesor = await tx.teacher.create({
          data: {
            apellido,
            nombre,
            apellidoNormalizado,
            nombreNormalizado,
            pendienteRevision: !esAdmin,
          },
          select: PROFESOR_SELECT,
        });

        await tx.auditLog.create({
          data: {
            usuarioId: actorId,
            accion: 'CREAR',
            entidad: 'Teacher',
            entidadId: profesor.id,
            detalle: {
              apellido: profesor.apellido,
              nombre: profesor.nombre,
              apellidoNormalizado: profesor.apellidoNormalizado,
              nombreNormalizado: profesor.nombreNormalizado,
              pendienteRevision: profesor.pendienteRevision,
            },
          },
        });

        return profesor;
      });
    } catch (error) {
      this.manejarErrorPrisma(error, 'DUPLICATE_CATALOG', 'El profesor ya existe');
    }
  }

  async actualizarProfesor(id: string, dto: UpdateProfesorDto, actorId: string) {
    const existente = await this.obtenerProfesorActivo(id);
    const apellido = dto.apellido.trim();
    const nombre = dto.nombre?.trim() || null;
    const apellidoNormalizado = normalizarTexto(apellido);
    const nombreNormalizado = nombre ? normalizarTexto(nombre) : '';

    const duplicado = await this.prisma.teacher.findFirst({
      where: {
        apellidoNormalizado,
        nombreNormalizado,
        NOT: { id },
      },
      select: { id: true },
    });
    if (duplicado) {
      throw new ConflictException({
        code: 'DUPLICATE_CATALOG',
        message: 'El profesor ya existe',
        existenteId: duplicado.id,
      });
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const profesor = await tx.teacher.update({
          where: { id },
          data: {
            apellido,
            nombre,
            apellidoNormalizado,
            nombreNormalizado,
            pendienteRevision: false,
          },
          select: PROFESOR_SELECT,
        });

        await tx.auditLog.create({
          data: {
            usuarioId: actorId,
            accion: 'MODIFICAR',
            entidad: 'Teacher',
            entidadId: profesor.id,
            detalle: {
              antes: {
                apellido: existente.apellido,
                nombre: existente.nombre,
                pendienteRevision: existente.pendienteRevision,
              },
              despues: {
                apellido: profesor.apellido,
                nombre: profesor.nombre,
                pendienteRevision: profesor.pendienteRevision,
              },
            },
          },
        });

        await recalcularSearchTextPorProfesorId(tx, profesor.id);

        return profesor;
      });
    } catch (error) {
      this.manejarErrorPrisma(error, 'DUPLICATE_CATALOG', 'El profesor ya existe');
    }
  }

  async fusionarProfesor(origenId: string, destinoId: string, actorId: string) {
    if (origenId === destinoId) {
      throw new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'El profesor de origen y destino deben ser distintos',
      });
    }

    const [origen, destino] = await Promise.all([
      this.prisma.teacher.findUnique({ where: { id: origenId }, select: PROFESOR_SELECT }),
      this.prisma.teacher.findUnique({ where: { id: destinoId }, select: PROFESOR_SELECT }),
    ]);

    if (!origen) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Profesor de origen no encontrado' });
    }
    if (!destino) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Profesor de destino no encontrado' });
    }
    if (origen.fusionadaEnId) {
      throw new ConflictException({
        code: 'VALIDATION_FAILED',
        message: 'El profesor de origen ya fue fusionado',
      });
    }
    if (destino.fusionadaEnId) {
      throw new ConflictException({
        code: 'VALIDATION_FAILED',
        message: 'El profesor de destino ya fue fusionado',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      // Reassign DocumentTeacher
      const relOrigen = await tx.documentTeacher.findMany({
        where: { profesorId: origenId },
        select: { documentoId: true },
      });
      const relDestino = await tx.documentTeacher.findMany({
        where: { profesorId: destinoId },
        select: { documentoId: true },
      });
      const destinoDocIds = new Set(relDestino.map((r) => r.documentoId));
      const docsMover = relOrigen.filter((r) => !destinoDocIds.has(r.documentoId));
      const docsEliminar = relOrigen.filter((r) => destinoDocIds.has(r.documentoId));

      if (docsMover.length > 0) {
        await tx.documentTeacher.updateMany({
          where: { profesorId: origenId, documentoId: { in: docsMover.map((r) => r.documentoId) } },
          data: { profesorId: destinoId },
        });
      }
      if (docsEliminar.length > 0) {
        await tx.documentTeacher.deleteMany({
          where: { profesorId: origenId, documentoId: { in: docsEliminar.map((r) => r.documentoId) } },
        });
      }

      // Reassign TeacherSchool
      const escuelasOrigen = await tx.teacherSchool.findMany({
        where: { profesorId: origenId },
        select: { escuelaId: true },
      });
      const escuelasDestino = await tx.teacherSchool.findMany({
        where: { profesorId: destinoId },
        select: { escuelaId: true },
      });
      const destinoEscuelaIds = new Set(escuelasDestino.map((r) => r.escuelaId));
      const escuelasMover = escuelasOrigen.filter((r) => !destinoEscuelaIds.has(r.escuelaId));
      const escuelasEliminar = escuelasOrigen.filter((r) => destinoEscuelaIds.has(r.escuelaId));

      if (escuelasMover.length > 0) {
        await tx.teacherSchool.updateMany({
          where: { profesorId: origenId, escuelaId: { in: escuelasMover.map((r) => r.escuelaId) } },
          data: { profesorId: destinoId },
        });
      }
      if (escuelasEliminar.length > 0) {
        await tx.teacherSchool.deleteMany({
          where: { profesorId: origenId, escuelaId: { in: escuelasEliminar.map((r) => r.escuelaId) } },
        });
      }

      // Repoint any users that reference the origin teacher (defensive, keeps FK valid)
      await tx.user.updateMany({
        where: { profesorId: origenId },
        data: { profesorId: destinoId },
      });

      const profesorFusionado = await tx.teacher.update({
        where: { id: origenId },
        data: { fusionadaEnId: destinoId, pendienteRevision: false },
        select: PROFESOR_SELECT,
      });

      await tx.auditLog.create({
        data: {
          usuarioId: actorId,
          accion: 'FUSIONAR',
          entidad: 'Teacher',
          entidadId: origenId,
          detalle: {
            origenId,
            destinoId,
            documentosReasignados: docsMover.length,
            documentosDuplicadosEliminados: docsEliminar.length,
            escuelasReasignadas: escuelasMover.length,
            escuelasDuplicadasEliminadas: escuelasEliminar.length,
          },
        },
      });

      await recalcularSearchTextPorProfesorId(tx, destinoId);

      return { origen: profesorFusionado, destinoId };
    });
  }

  private async obtenerMateriaActiva(id: string) {
    const materia = await this.prisma.subject.findUnique({
      where: { id },
      select: MATERIA_SELECT,
    });
    if (!materia || materia.fusionadaEnId) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Materia no encontrada' });
    }
    return materia;
  }

  private async obtenerProfesorActivo(id: string) {
    const profesor = await this.prisma.teacher.findUnique({
      where: { id },
      select: PROFESOR_SELECT,
    });
    if (!profesor || profesor.fusionadaEnId) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Profesor no encontrado' });
    }
    return profesor;
  }

  private normalizarBusqueda(q?: string): string | undefined {
    if (!q) return undefined;
    const normalizado = normalizarTexto(q);
    return normalizado.length > 0 ? normalizado : undefined;
  }

  private manejarErrorPrisma(error: unknown, code: string, message: string): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException({ code, message });
    }
    throw error;
  }
}
