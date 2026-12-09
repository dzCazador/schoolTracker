-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('FOTOCOPIA', 'TRABAJO_PRACTICO', 'PROPUESTA', 'CRONOGRAMA', 'INSTITUCIONAL', 'OTRO');

-- CreateEnum
CREATE TYPE "DocumentState" AS ENUM ('PENDIENTE_CARGA', 'ACTIVO', 'EN_REVISION', 'ELIMINADO');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'PROFESOR', 'MOSTRADOR');

-- CreateEnum
CREATE TYPE "StorageProvider" AS ENUM ('SUPABASE', 'GOOGLE_DRIVE');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREAR', 'MODIFICAR', 'ELIMINAR', 'DESCARGAR', 'LOGIN', 'FUSIONAR');

-- CreateTable
CREATE TABLE "School" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "sigla" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "School_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subject" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "nombreNormalizado" TEXT NOT NULL,
    "pendienteRevision" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Teacher" (
    "id" TEXT NOT NULL,
    "nombre" TEXT,
    "apellido" TEXT NOT NULL,
    "nombreNormalizado" TEXT NOT NULL DEFAULT '',
    "apellidoNormalizado" TEXT NOT NULL,
    "pendienteRevision" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Teacher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TeacherSchool" (
    "profesorId" TEXT NOT NULL,
    "escuelaId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeacherSchool_pkey" PRIMARY KEY ("profesorId","escuelaId")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT,
    "escuelaId" TEXT NOT NULL,
    "tipo" "DocumentType" NOT NULL,
    "estado" "DocumentState" NOT NULL,
    "declaracionCatedra" BOOLEAN NOT NULL DEFAULT false,
    "searchText" TEXT NOT NULL DEFAULT '',
    "creadoPorId" TEXT NOT NULL,
    "actualizadoPorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentSubject" (
    "documentoId" TEXT NOT NULL,
    "materiaId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentSubject_pkey" PRIMARY KEY ("documentoId","materiaId")
);

-- CreateTable
CREATE TABLE "DocumentTeacher" (
    "documentoId" TEXT NOT NULL,
    "profesorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentTeacher_pkey" PRIMARY KEY ("documentoId","profesorId")
);

-- CreateTable
CREATE TABLE "DocumentCourse" (
    "id" TEXT NOT NULL,
    "documentoId" TEXT NOT NULL,
    "anioLectivo" INTEGER NOT NULL,
    "anioCursada" TEXT,
    "division" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentCourse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentFile" (
    "id" TEXT NOT NULL,
    "documentoId" TEXT NOT NULL,
    "nombreOriginal" TEXT NOT NULL,
    "claveStorage" TEXT NOT NULL,
    "proveedorStorage" "StorageProvider" NOT NULL,
    "mimeType" TEXT NOT NULL,
    "tamanioBytes" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "documentoEliminado" BOOLEAN NOT NULL DEFAULT false,
    "orden" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "usuario" TEXT NOT NULL,
    "claveHash" TEXT NOT NULL,
    "rol" "UserRole" NOT NULL,
    "profesorId" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "ultimoLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "accion" "AuditAction" NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT NOT NULL,
    "detalle" JSONB,
    "creadoAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportRun" (
    "id" TEXT NOT NULL,
    "modo" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cantidades" JSONB NOT NULL,
    "rutaReporte" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImportRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "School_sigla_key" ON "School"("sigla");

-- CreateIndex
CREATE UNIQUE INDEX "Subject_nombreNormalizado_key" ON "Subject"("nombreNormalizado");

-- CreateIndex
CREATE UNIQUE INDEX "Teacher_apellidoNormalizado_nombreNormalizado_key" ON "Teacher"("apellidoNormalizado", "nombreNormalizado");

-- CreateIndex
CREATE INDEX "TeacherSchool_escuelaId_idx" ON "TeacherSchool"("escuelaId");

-- CreateIndex
CREATE INDEX "Document_estado_escuelaId_idx" ON "Document"("estado", "escuelaId");

-- CreateIndex
CREATE INDEX "Document_searchText_idx" ON "Document"("searchText");

-- CreateIndex
CREATE INDEX "DocumentSubject_materiaId_idx" ON "DocumentSubject"("materiaId");

-- CreateIndex
CREATE INDEX "DocumentTeacher_profesorId_idx" ON "DocumentTeacher"("profesorId");

-- CreateIndex
CREATE INDEX "DocumentCourse_anioLectivo_anioCursada_idx" ON "DocumentCourse"("anioLectivo", "anioCursada");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentFile_claveStorage_key" ON "DocumentFile"("claveStorage");

-- CreateIndex
CREATE INDEX "DocumentFile_documentoId_idx" ON "DocumentFile"("documentoId");

-- CreateIndex
CREATE INDEX "DocumentFile_sha256_idx" ON "DocumentFile"("sha256");

-- CreateIndex
CREATE UNIQUE INDEX "User_usuario_key" ON "User"("usuario");

-- CreateIndex
CREATE INDEX "User_profesorId_idx" ON "User"("profesorId");

-- CreateIndex
CREATE INDEX "AuditLog_entidad_entidadId_idx" ON "AuditLog"("entidad", "entidadId");

-- CreateIndex
CREATE INDEX "AuditLog_creadoAt_idx" ON "AuditLog"("creadoAt");

-- AddForeignKey
ALTER TABLE "TeacherSchool" ADD CONSTRAINT "TeacherSchool_profesorId_fkey" FOREIGN KEY ("profesorId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeacherSchool" ADD CONSTRAINT "TeacherSchool_escuelaId_fkey" FOREIGN KEY ("escuelaId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_escuelaId_fkey" FOREIGN KEY ("escuelaId") REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_creadoPorId_fkey" FOREIGN KEY ("creadoPorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_actualizadoPorId_fkey" FOREIGN KEY ("actualizadoPorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentSubject" ADD CONSTRAINT "DocumentSubject_documentoId_fkey" FOREIGN KEY ("documentoId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentSubject" ADD CONSTRAINT "DocumentSubject_materiaId_fkey" FOREIGN KEY ("materiaId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentTeacher" ADD CONSTRAINT "DocumentTeacher_documentoId_fkey" FOREIGN KEY ("documentoId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentTeacher" ADD CONSTRAINT "DocumentTeacher_profesorId_fkey" FOREIGN KEY ("profesorId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentCourse" ADD CONSTRAINT "DocumentCourse_documentoId_fkey" FOREIGN KEY ("documentoId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentFile" ADD CONSTRAINT "DocumentFile_documentoId_fkey" FOREIGN KEY ("documentoId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_profesorId_fkey" FOREIGN KEY ("profesorId") REFERENCES "Teacher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Manual block (not generated by Prisma). Prisma schema cannot express these
-- objects, so prisma migrate dev will report them as drift. Keep them here.
-- ---------------------------------------------------------------------------

-- Substring search on Document.searchText (odd/04 "Índices", 05). Requires the
-- pg_trgm extension, which Supabase provides.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX "Document_searchText_trgm_idx" ON "Document" USING GIN ("searchText" gin_trgm_ops);

-- Duplicate course rows (same documento, year, curso and division). A plain UNIQUE
-- treats NULLs as distinct, so rows without anioCursada/division would repeat.
-- NULLS NOT DISTINCT requires PostgreSQL 15 or newer.
CREATE UNIQUE INDEX "DocumentCourse_documentoId_anioLectivo_anioCursada_division_key" ON "DocumentCourse" ("documentoId", "anioLectivo", "anioCursada", "division") NULLS NOT DISTINCT;