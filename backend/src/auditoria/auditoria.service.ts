import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ListarAuditoriaDto } from './dto/listar-auditoria.dto.js';

const AUDITORIA_SELECT = {
  id: true,
  accion: true,
  entidad: true,
  entidadId: true,
  detalle: true,
  creadoAt: true,
  usuario: {
    select: {
      id: true,
      usuario: true,
      rol: true,
    },
  },
} satisfies Prisma.AuditLogSelect;

@Injectable()
export class AuditoriaService {
  constructor(private readonly prisma: PrismaService) {}

  async listar(dto: ListarAuditoriaDto) {
    const limit = dto.limit ?? 50;
    const offset = dto.offset ?? 0;

    const where: Prisma.AuditLogWhereInput = {};
    if (dto.entidad?.trim()) {
      where.entidad = dto.entidad.trim();
    }
    if (dto.entidadId) {
      where.entidadId = dto.entidadId;
    }
    if (dto.usuarioId) {
      where.usuarioId = dto.usuarioId;
    }

    const creadoAt: Prisma.DateTimeFilter = {};
    if (dto.desde) {
      creadoAt.gte = new Date(dto.desde);
    }
    if (dto.hasta) {
      creadoAt.lte = this.finDeDiaSiCorresponde(dto.hasta);
    }
    if (dto.desde || dto.hasta) {
      where.creadoAt = creadoAt;
    }

    const [total, data] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        select: AUDITORIA_SELECT,
        orderBy: { creadoAt: 'desc' },
        skip: offset,
        take: limit,
      }),
    ]);

    return {
      data,
      meta: { total, limit, offset },
    };
  }

  private finDeDiaSiCorresponde(valor: string): Date {
    // If the caller sent a date-only value (YYYY-MM-DD), include the whole day.
    if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
      return new Date(`${valor}T23:59:59.999Z`);
    }
    return new Date(valor);
  }
}
