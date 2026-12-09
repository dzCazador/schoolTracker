import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { normalizarTexto } from '../common/normalizacion.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { BuscarDocumentosDto } from './dto/buscar-documentos.dto.js';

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
  constructor(private readonly prisma: PrismaService) {}

  async buscar(dto: BuscarDocumentosDto) {
    const tokens = this.tokenizar(dto.q);
    const limit = this.resolverLimit(dto.limit, tokens);
    const offset = dto.offset ?? 0;

    if (tokens.length === 0) {
      return this.buscarRecientes(limit, offset);
    }

    return this.buscarPorTokens(tokens, limit, offset);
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

  private async buscarRecientes(limit: number, offset: number) {
    const where: Prisma.DocumentWhereInput = { estado: 'ACTIVO' };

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

  private async buscarPorTokens(tokens: string[], limit: number, offset: number) {
    const where: Prisma.DocumentWhereInput = {
      estado: 'ACTIVO',
      AND: tokens.map((token) => ({ searchText: { contains: token } })),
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
