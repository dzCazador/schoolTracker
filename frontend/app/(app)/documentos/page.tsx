"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ApiError } from "../../services/api";
import {
  obtenerDescargaArchivo,
  obtenerDocumento,
  type DocumentoArchivo,
  type DocumentoDetalle,
  type DocumentoEstado,
} from "../../services/documentos";

const TIPO_LABELS: Record<string, string> = {
  FOTOCOPIA: "Fotocopia",
  TRABAJO_PRACTICO: "Trabajo práctico",
  PROPUESTA: "Propuesta",
  CRONOGRAMA: "Cronograma",
  INSTITUCIONAL: "Institucional",
  OTRO: "Otro",
};

const ESTADO_LABELS: Record<DocumentoEstado, string> = {
  ACTIVO: "Activo",
  EN_REVISION: "En revisión",
  PENDIENTE_CARGA: "Pendiente de carga",
  ELIMINADO: "Eliminado",
};

function formatTipo(tipo: string): string {
  return TIPO_LABELS[tipo] ?? tipo;
}

function formatEstado(estado: string): string {
  return ESTADO_LABELS[estado as DocumentoEstado] ?? estado;
}

function estadoBadgeClass(estado: string): string {
  switch (estado) {
    case "ACTIVO":
      return "bg-green-100 text-green-800";
    case "EN_REVISION":
      return "bg-amber-100 text-amber-800";
    case "PENDIENTE_CARGA":
      return "bg-blue-100 text-blue-800";
    case "ELIMINADO":
      return "bg-red-100 text-red-800";
    default:
      return "bg-slate-100 text-slate-700";
  }
}

function formatDate(value?: string): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function mimeLabel(mimeType: string): string {
  const normalized = mimeType.toLowerCase();
  if (normalized.includes("pdf")) return "PDF";
  if (normalized.includes("wordprocessingml") || normalized.includes("docx")) return "DOCX";
  if (normalized.includes("jpeg") || normalized.includes("jpg")) return "JPG";
  if (normalized.includes("png")) return "PNG";
  return "Archivo";
}

function formatCurso(curso: { anioLectivo: number; anioCursada: string | null; division: string | null }): string {
  const parts: string[] = [String(curso.anioLectivo)];
  if (curso.anioCursada) {
    const course = `${curso.anioCursada}°`;
    const division = curso.division?.trim();
    parts.push(division ? `${course} ${division}` : `${course} (todas las divisiones)`);
  }
  return parts.join(" · ");
}

function formatProfesor(apellido: string, nombre: string | null): string {
  const trimmedApellido = apellido.trim();
  const trimmedNombre = nombre?.trim();
  if (trimmedNombre) return `${trimmedApellido}, ${trimmedNombre}`;
  return trimmedApellido;
}

function LoadingState() {
  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-4xl space-y-4" aria-label="Cargando ficha">
        <div className="h-8 w-2/3 animate-pulse rounded bg-slate-200" />
        <div className="h-24 animate-pulse rounded-lg border border-slate-200 bg-white" />
        <div className="h-48 animate-pulse rounded-lg border border-slate-200 bg-white" />
      </div>
    </main>
  );
}

function DocumentoDetalleContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id")?.trim() ?? "";

  if (!id) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-3xl rounded-lg border border-amber-200 bg-amber-50 p-6">
          <h1 className="text-xl font-semibold text-amber-900">Falta el documento</h1>
          <p className="mt-2 text-sm text-amber-800">
            No se indicó qué documento querés ver.
          </p>
          <Link
            href="/buscar"
            className="mt-4 inline-flex items-center justify-center rounded-md border border-amber-300 bg-white px-4 py-2 text-sm font-medium text-amber-900 hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
          >
            Volver a buscar
          </Link>
        </div>
      </main>
    );
  }

  return <DocumentoDetalleLoader key={id} id={id} />;
}

function DocumentoDetalleLoader({ id }: { id: string }) {
  const [documento, setDocumento] = useState<DocumentoDetalle | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const data = await obtenerDocumento(id);
        if (!active) return;
        setDocumento(data);
        setErrorMessage(null);
      } catch (error) {
        if (!active) return;
        const message = error instanceof ApiError ? error.message : "No se pudo cargar el documento.";
        setErrorMessage(message);
        setDocumento(null);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [id]);

  async function handleDownload(archivo: DocumentoArchivo) {
    if (!documento) return;
    setDownloadError(null);
    setDownloadingId(archivo.id);
    try {
      const data = await obtenerDescargaArchivo(documento.id, archivo.id);
      const url = data.downloadUrl ?? data.url;
      if (!url) throw new Error("No se recibió la URL de descarga.");
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "No se pudo descargar el archivo.";
      setDownloadError(message);
    } finally {
      setDownloadingId(null);
    }
  }

  if (loading) {
    return <LoadingState />;
  }

  if (errorMessage || !documento) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-3xl rounded-lg border border-red-200 bg-red-50 p-6" role="alert">
          <h1 className="text-xl font-semibold text-red-800">No se pudo cargar el documento</h1>
          <p className="mt-2 text-sm text-red-700">{errorMessage ?? "Ocurrió un error."}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-400"
            >
              Reintentar
            </button>
            <Link
              href="/buscar"
              className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
            >
              Volver a buscar
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-slate-500">
              <Link href="/buscar" className="hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 rounded">
                Buscar
              </Link>
              <span aria-hidden="true"> / </span>
              <span>Ficha del documento</span>
            </p>
            <h1 className="mt-2 text-2xl font-semibold text-slate-900">{documento.titulo}</h1>
          </div>
          <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${estadoBadgeClass(documento.estado)}`}>
            {formatEstado(documento.estado)}
          </span>
        </div>

        {downloadError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4" role="alert">
            <p className="text-sm font-medium text-red-800">No se pudo descargar el archivo.</p>
            <p className="mt-1 text-sm text-red-700">{downloadError}</p>
          </div>
        ) : null}

        <section className="rounded-lg border border-slate-200 bg-white p-4 md:p-6">
          <h2 className="text-lg font-semibold text-slate-900">Datos</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-medium text-slate-600">Tipo</dt>
              <dd className="mt-1 text-sm text-slate-900">{formatTipo(documento.tipo)}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-600">Escuela</dt>
              <dd className="mt-1 text-sm text-slate-900">
                {documento.escuela.sigla ? `${documento.escuela.sigla} - ${documento.escuela.nombre}` : documento.escuela.nombre}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-600">Actualizado</dt>
              <dd className="mt-1 text-sm text-slate-900">{formatDate(documento.updatedAt)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm font-medium text-slate-600">Descripción</dt>
              <dd className="mt-1 text-sm text-slate-900">{documento.descripcion?.trim() || "Sin descripción."}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-4 md:p-6">
          <h2 className="text-lg font-semibold text-slate-900">Materias, cursos y profesores</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <div>
              <h3 className="text-sm font-medium text-slate-600">Materias</h3>
              {documento.materias.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {documento.materias.map((materia) => (
                    <span key={materia.id} className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">
                      {materia.nombre}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-500">Sin materias.</p>
              )}
            </div>

            <div>
              <h3 className="text-sm font-medium text-slate-600">Cursos</h3>
              {documento.cursos.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {documento.cursos.map((curso, index) => (
                    <span key={`${curso.anioLectivo}-${curso.anioCursada ?? ""}-${curso.division ?? ""}-${index}`} className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">
                      {formatCurso(curso)}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-500">Sin cursos.</p>
              )}
            </div>

            <div>
              <h3 className="text-sm font-medium text-slate-600">Profesores</h3>
              {documento.profesores.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {documento.profesores.map((profesor) => (
                    <span key={profesor.id} className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">
                      {formatProfesor(profesor.apellido, profesor.nombre)}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-500">Sin profesores.</p>
              )}
            </div>
          </div>
        </section>

        {documento.palabrasClave && documento.palabrasClave.length > 0 ? (
          <section className="rounded-lg border border-slate-200 bg-white p-4 md:p-6">
            <h2 className="text-lg font-semibold text-slate-900">Palabras clave</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {documento.palabrasClave.map((palabra) => (
                <span key={palabra} className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">
                  {palabra}
                </span>
              ))}
            </div>
          </section>
        ) : null}

        <section className="rounded-lg border border-slate-200 bg-white p-4 md:p-6">
          <h2 className="text-lg font-semibold text-slate-900">Archivos</h2>
          {documento.archivos.length > 0 ? (
            <ul className="mt-4 divide-y divide-slate-200 rounded-md border border-slate-200">
              {documento.archivos.map((archivo) => (
                <li key={archivo.id} className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{archivo.nombreOriginal}</p>
                    <p className="text-xs text-slate-600">
                      {mimeLabel(archivo.mimeType)} · {formatBytes(archivo.tamanioBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDownload(archivo)}
                    disabled={downloadingId === archivo.id}
                    className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {downloadingId === archivo.id ? "Descargando..." : "Descargar"}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-slate-500">Este documento no tiene archivos.</p>
          )}
        </section>
      </div>
    </main>
  );
}

export default function DocumentoPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <DocumentoDetalleContent />
    </Suspense>
  );
}
