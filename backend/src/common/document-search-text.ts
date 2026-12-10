import type { Prisma, PrismaClient } from '@prisma/client';
import { normalizarTexto } from './normalizacion.js';

type PrismaDb = PrismaClient | Prisma.TransactionClient;

const TIPO_LABELS: Record<string, string> = {
  FOTOCOPIA: 'fotocopia',
  TRABAJO_PRACTICO: 'trabajo practico',
  PROPUESTA: 'propuesta',
  CRONOGRAMA: 'cronograma',
  INSTITUCIONAL: 'institucional',
  OTRO: 'otro',
};

export interface DocumentoParaSearchText {
  titulo: string;
  descripcion?: string | null;
  tipo: string;
  escuela: { nombre: string; sigla: string };
  materias: Array<{ nombre: string }>;
  profesores: Array<{ apellido: string; nombre: string | null }>;
  cursos: Array<{ anioLectivo: number; anioCursada: string | null; division: string | null }>;
  archivos: Array<{ nombreOriginal: string }>;
  palabrasClave?: string[];
}

export function construirSearchText(documento: DocumentoParaSearchText): string {
  const partes: string[] = [];

  partes.push(documento.titulo);
  if (documento.descripcion) partes.push(documento.descripcion);

  for (const materia of documento.materias) {
    partes.push(materia.nombre);
  }

  for (const profesor of documento.profesores) {
    partes.push(profesor.apellido);
    if (profesor.nombre) partes.push(profesor.nombre);
    partes.push(`${profesor.apellido} ${profesor.nombre ?? ''}`.trim());
  }

  partes.push(documento.escuela.nombre);
  partes.push(documento.escuela.sigla);

  for (const curso of documento.cursos) {
    partes.push(String(curso.anioLectivo));
    if (curso.anioCursada) {
      partes.push(curso.anioCursada);
      if (curso.division) {
        partes.push(`${curso.anioCursada} ${curso.division}`);
        partes.push(`${curso.anioCursada}${curso.division}`);
      } else {
        partes.push('todas las divisiones');
      }
    }
    if (curso.division) {
      partes.push(curso.division);
    }
  }

  partes.push(TIPO_LABELS[documento.tipo] ?? documento.tipo);

  for (const palabraClave of documento.palabrasClave ?? []) {
    partes.push(palabraClave);
  }

  for (const archivo of documento.archivos) {
    partes.push(archivo.nombreOriginal);
  }

  return normalizarTexto(partes.filter(Boolean).join(' '));
}

const DOCUMENTO_SEARCH_SELECT = {
  id: true,
  titulo: true,
  descripcion: true,
  tipo: true,
  palabrasClave: true,
  escuela: { select: { nombre: true, sigla: true } },
  materias: { select: { materia: { select: { nombre: true } } } },
  profesores: { select: { profesor: { select: { apellido: true, nombre: true } } } },
  cursos: { select: { anioLectivo: true, anioCursada: true, division: true } },
  archivos: { select: { nombreOriginal: true }, where: { documentoEliminado: false } },
} as const;

type DocumentoSearchRow = Prisma.DocumentGetPayload<{ select: typeof DOCUMENTO_SEARCH_SELECT }>;

function aDocumentoParaSearchText(row: DocumentoSearchRow): DocumentoParaSearchText {
  return {
    titulo: row.titulo,
    descripcion: row.descripcion,
    tipo: row.tipo,
    escuela: row.escuela,
    materias: row.materias.map((m) => m.materia),
    profesores: row.profesores.map((p) => p.profesor),
    cursos: row.cursos,
    archivos: row.archivos,
    palabrasClave: row.palabrasClave,
  };
}

async function recalcularDocumentos(db: PrismaDb, documentoIds: string[]): Promise<number> {
  if (documentoIds.length === 0) return 0;

  const rows = await db.document.findMany({
    where: { id: { in: documentoIds }, estado: { not: 'ELIMINADO' } },
    select: DOCUMENTO_SEARCH_SELECT,
  });

  for (const row of rows) {
    const searchText = construirSearchText(aDocumentoParaSearchText(row));
    await db.document.update({
      where: { id: row.id },
      data: { searchText },
    });
  }

  return rows.length;
}

export async function recalcularSearchTextPorDocumentoId(db: PrismaDb, documentoId: string): Promise<void> {
  await recalcularDocumentos(db, [documentoId]);
}

export async function recalcularSearchTextPorMateriaId(db: PrismaDb, materiaId: string): Promise<number> {
  const vinculos = await db.documentSubject.findMany({
    where: { materiaId, documento: { estado: { not: 'ELIMINADO' } } },
    select: { documentoId: true },
  });
  return recalcularDocumentos(db, vinculos.map((v) => v.documentoId));
}

export async function recalcularSearchTextPorProfesorId(db: PrismaDb, profesorId: string): Promise<number> {
  const vinculos = await db.documentTeacher.findMany({
    where: { profesorId, documento: { estado: { not: 'ELIMINADO' } } },
    select: { documentoId: true },
  });
  return recalcularDocumentos(db, vinculos.map((v) => v.documentoId));
}

export async function recalcularSearchTextPorEscuelaId(db: PrismaDb, escuelaId: string): Promise<number> {
  const documentos = await db.document.findMany({
    where: { escuelaId, estado: { not: 'ELIMINADO' } },
    select: { id: true },
  });
  return recalcularDocumentos(db, documentos.map((d) => d.id));
}
