"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ApiError } from "../services/api";
import {
  obtenerDescargaArchivo,
  obtenerDocumento,
  type DocumentoArchivo,
  type DocumentoDetalle,
  type DocumentoEstado,
} from "../services/documentos";

export type DocumentoPreviewProps = {
  documentoId: string;
  titulo?: string;
  estado?: DocumentoEstado | string;
  fichaHref?: string;
  reloadSignal?: number;
  className?: string;
  onClose: () => void;
};

function formatDocEstadoLabel(estado: string): string {
  if (estado === "ACTIVO") return "Confirmado";
  return "Pendiente";
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
      {children}
    </span>
  );
}

export function DocumentoPreview({
  documentoId,
  titulo,
  estado,
  fichaHref,
  reloadSignal,
  className,
  onClose,
}: DocumentoPreviewProps) {
  const [detail, setDetail] = useState<DocumentoDetalle | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(true);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<{ archivoId: string; url: string } | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [detailReloadKey, setDetailReloadKey] = useState(0);
  const [urlReloadKey, setUrlReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        if (!active) return;
        setLoadingDetail(true);
        setDetailError(null);
        try {
          const data = await obtenerDocumento(documentoId);
          if (!active) return;
          setDetail(data);
        } catch (e) {
          if (!active) return;
          setDetail(null);
          setDetailError(errorMessage(e, "No se pudo cargar el documento."));
        } finally {
          if (active) setLoadingDetail(false);
        }
      })();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [documentoId, detailReloadKey]);

  const selectedFile = useMemo<DocumentoArchivo | null>(() => {
    if (!detail || detail.archivos.length === 0) return null;
    return detail.archivos.find((file) => file.id === selectedFileId) ?? detail.archivos[0] ?? null;
  }, [detail, selectedFileId]);

  const selectedFileValueId = selectedFile?.id ?? null;

  useEffect(() => {
    if (!selectedFileValueId) return undefined;
    let active = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        if (!active) return;
        setLoadingUrl(true);
        setUrlError(null);
        try {
          const data = await obtenerDescargaArchivo(documentoId, selectedFileValueId);
          if (!active) return;
          const url = data.downloadUrl ?? data.url;
          if (!url) throw new Error("No se recibió la URL de descarga.");
          setPreviewUrl({ archivoId: selectedFileValueId, url });
        } catch (e) {
          if (!active) return;
          setPreviewUrl(null);
          setUrlError(errorMessage(e, "No se pudo cargar la vista previa."));
        } finally {
          if (active) setLoadingUrl(false);
        }
      })();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [documentoId, selectedFileValueId, urlReloadKey, reloadSignal]);

  const effectivePreviewUrl =
    selectedFile && previewUrl?.archivoId === selectedFile.id ? previewUrl.url : null;
  const selectedMimeType = selectedFile?.mimeType.toLowerCase() ?? "";
  const isPdf = selectedMimeType === "application/pdf";
  const isImage = selectedMimeType === "image/jpeg" || selectedMimeType === "image/png";
  const isLoadingPreview = loadingDetail || loadingUrl || (selectedFile !== null && effectivePreviewUrl === null && !urlError);

  const displayTitulo = titulo ?? detail?.titulo ?? "Documento";
  const displayEstado = estado ?? detail?.estado ?? null;
  const resolvedFichaHref = fichaHref ?? `/documentos?id=${encodeURIComponent(documentoId)}`;
  const sectionClassName = ["w-full overflow-hidden rounded-lg border border-slate-200 bg-white", className]
    .filter((value): value is string => Boolean(value))
    .join(" ");

  const handleRetry = () => {
    setDetailReloadKey((key) => key + 1);
    setUrlReloadKey((key) => key + 1);
  };

  return (
    <section aria-label="Vista previa del documento" className={sectionClassName}>
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold text-slate-900" title={displayTitulo}>
            {displayTitulo}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {displayEstado ? <Badge>{formatDocEstadoLabel(displayEstado)}</Badge> : null}
            <Link
              href={resolvedFichaHref}
              className="rounded text-sm font-medium text-slate-700 underline hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
            >
              Ver ficha completa
            </Link>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar vista previa"
          className="shrink-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
        >
          Cerrar
        </button>
      </div>

      <div className="space-y-3 px-4 py-3">
        {loadingDetail ? (
          <div role="status" aria-live="polite">
            <p className="text-sm text-slate-600">Cargando vista previa...</p>
            <div className="mt-3 h-64 animate-pulse rounded-md bg-slate-100" aria-hidden="true" />
          </div>
        ) : detailError ? (
          <div className="rounded-md border border-red-200 bg-red-50 p-3" role="alert">
            <p className="text-sm font-medium text-red-800">No se pudo cargar la vista previa.</p>
            <p className="mt-1 text-sm text-red-700">{detailError}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="mt-3 inline-flex items-center justify-center rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-400"
            >
              Reintentar
            </button>
          </div>
        ) : !detail || detail.archivos.length === 0 ? (
          <p className="text-sm text-slate-600">Este documento no tiene archivos.</p>
        ) : (
          <>
            {selectedFile && detail.archivos.length > 1 ? (
              <div>
                <label htmlFor="preview-archivo" className="block text-sm font-medium text-slate-700">
                  Archivo
                </label>
                <select
                  id="preview-archivo"
                  value={selectedFile.id}
                  onChange={(e) => setSelectedFileId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  {detail.archivos.map((file) => (
                    <option key={file.id} value={file.id}>
                      {file.nombreOriginal}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {urlError ? (
              <div className="rounded-md border border-red-200 bg-red-50 p-3" role="alert">
                <p className="text-sm font-medium text-red-800">No se pudo cargar la vista previa.</p>
                <p className="mt-1 text-sm text-red-700">{urlError}</p>
                <button
                  type="button"
                  onClick={handleRetry}
                  className="mt-3 inline-flex items-center justify-center rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-400"
                >
                  Reintentar
                </button>
              </div>
            ) : isLoadingPreview || !selectedFile || !effectivePreviewUrl ? (
              <div role="status" aria-live="polite">
                <p className="text-sm text-slate-600">Cargando vista previa...</p>
                <div className="mt-3 h-64 animate-pulse rounded-md bg-slate-100" aria-hidden="true" />
              </div>
            ) : isPdf ? (
              <iframe
                title={`Vista previa de ${selectedFile.nombreOriginal}`}
                src={effectivePreviewUrl}
                className="document-preview-paper h-[70vh] w-full rounded-md border border-slate-200"
              />
            ) : isImage ? (
              <div className="document-preview-paper max-h-[70vh] overflow-auto rounded-md border border-slate-200">
                {/* eslint-disable-next-line @next/next/no-img-element -- signed preview URL with unknown dimensions */}
                <img
                  src={effectivePreviewUrl}
                  alt={`Vista previa de ${selectedFile.nombreOriginal}`}
                  className="h-auto w-full"
                />
              </div>
            ) : (
              <div className="space-y-3 rounded-md border border-slate-200 p-3">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium text-slate-900">{selectedFile.nombreOriginal}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    {selectedFile.mimeType} · {formatFileSize(selectedFile.tamanioBytes)}
                  </p>
                </div>
                <p className="text-sm text-slate-600">La vista previa no está disponible para este tipo de archivo.</p>
                <a
                  href={effectivePreviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  Abrir archivo
                </a>
              </div>
            )}

            <button
              type="button"
              disabled={loadingDetail || loadingUrl}
              onClick={() => setUrlReloadKey((key) => key + 1)}
              className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Recargar vista previa
            </button>
          </>
        )}
      </div>
    </section>
  );
}
