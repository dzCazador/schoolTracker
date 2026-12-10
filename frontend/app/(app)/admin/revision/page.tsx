"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "../../../components/confirm-dialog";
import { RoleGuard } from "../../../components/role-guard";
import { ApiError } from "../../../services/api";
import {
  actualizarMateria,
  actualizarProfesor,
  fusionarMateria,
  fusionarProfesor,
  listarEscuelas,
  listarMaterias,
  listarProfesores,
  type Escuela,
  type Materia,
  type Profesor,
} from "../../../services/catalogos";
import {
  actualizarDocumento,
  eliminarDocumento,
  obtenerDescargaArchivo,
  obtenerDocumento,
  obtenerRevision,
  publicarDocumento,
  type ActualizarDocumentoInput,
  type CrearBorradorCursoInput,
  type DocumentoArchivo,
  type DocumentoCurso,
  type DocumentoDetalle,
  type DocumentoEstado,
  type DocumentoTipo,
  type RevisionDocumento,
  type RevisionMateria,
  type RevisionProfesor,
  type RevisionResponse,
} from "../../../services/documentos";

type Tab = "documentos" | "materias" | "profesores";

type DocFilter = "all" | "pending" | "confirmed";

const TABS: { id: Tab; label: string }[] = [
  { id: "documentos", label: "Documentos" },
  { id: "materias", label: "Materias" },
  { id: "profesores", label: "Profesores" },
];

const TIPO_OPTIONS: { value: DocumentoTipo; label: string }[] = [
  { value: "FOTOCOPIA", label: "Fotocopia" },
  { value: "TRABAJO_PRACTICO", label: "Trabajo práctico" },
  { value: "PROPUESTA", label: "Propuesta" },
  { value: "CRONOGRAMA", label: "Cronograma" },
  { value: "INSTITUCIONAL", label: "Institucional" },
  { value: "OTRO", label: "Otro" },
];

const CURSO_OPTIONS = ["", "1", "2", "3", "4", "5", "6"] as const;

function formatTipo(tipo: string): string {
  return TIPO_OPTIONS.find((t) => t.value === tipo)?.label ?? tipo;
}

function formatDocEstadoLabel(estado: DocumentoEstado): string {
  if (estado === "ACTIVO") return "Confirmado";
  return "Pendiente";
}

function formatDate(value: string): string {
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

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatCurso(curso: DocumentoCurso): string {
  const parts: string[] = [String(curso.anioLectivo)];
  if (curso.anioCursada) {
    const courseLabel = `${curso.anioCursada}°`;
    const division = curso.division?.trim();
    parts.push(division ? `${courseLabel} ${division}` : `${courseLabel} (todas)`);
  }
  return parts.join(" · ");
}

function formatProfesor(apellido: string, nombre: string | null): string {
  const a = apellido.trim();
  const n = nombre?.trim();
  return n ? `${a}, ${n}` : a;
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

function DocumentPreviewPanel({
  documentoId,
  titulo,
  estado,
  reloadSignal,
  onClose,
}: {
  documentoId: string;
  titulo: string;
  estado: DocumentoEstado;
  reloadSignal: number;
  onClose: () => void;
}) {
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

  const handleRetry = () => {
    setDetailReloadKey((key) => key + 1);
    setUrlReloadKey((key) => key + 1);
  };

  return (
    <section
      aria-label="Vista previa del documento"
      className="w-full shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:w-[40%] lg:overflow-y-auto"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold text-slate-900" title={titulo}>
            {titulo}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge>{formatDocEstadoLabel(estado)}</Badge>
            <Link
              href={`/documentos?id=${encodeURIComponent(documentoId)}`}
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
                className="h-[70vh] w-full rounded-md border border-slate-200"
              />
            ) : isImage ? (
              <div className="max-h-[70vh] overflow-auto rounded-md border border-slate-200">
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

function TabBar({ active, onChange }: { active: Tab; onChange: (tab: Tab) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="Secciones de revisión">
      {TABS.map((tab) => {
        const selected = active === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`panel-${tab.id}`}
            id={`tab-${tab.id}`}
            onClick={() => onChange(tab.id)}
            className={[
              "rounded-md px-4 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-slate-400",
              selected ? "bg-slate-900 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
            ].join(" ")}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3" aria-label="Cargando" role="status">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-lg border border-slate-200 bg-white" />
      ))}
    </div>
  );
}

type CourseRow = { anioLectivo: string; anioCursada: string; division: string };

type DocEditState = {
  id: string;
  titulo: string;
  descripcion: string;
  tipo: DocumentoTipo;
  escuelaId: string;
  materiaIds: string[];
  profesorIds: string[];
  cursos: CourseRow[];
  palabrasClave: string[];
  keywordInput: string;
};

function toCourseRows(cursos: DocumentoCurso[]): CourseRow[] {
  if (cursos.length === 0) {
    return [{ anioLectivo: String(new Date().getFullYear()), anioCursada: "", division: "" }];
  }
  return cursos.map((c) => ({
    anioLectivo: String(c.anioLectivo),
    anioCursada: c.anioCursada ?? "",
    division: c.division ?? "",
  }));
}

function buildEditState(doc: {
  id: string;
  titulo: string;
  descripcion: string | null;
  tipo: string;
  escuela: { id: string };
  materias: { id: string }[];
  profesores: { id: string }[];
  cursos: DocumentoCurso[];
  palabrasClave?: string[];
}): DocEditState {
  return {
    id: doc.id,
    titulo: doc.titulo,
    descripcion: doc.descripcion ?? "",
    tipo: (TIPO_OPTIONS.some((t) => t.value === doc.tipo) ? doc.tipo : "OTRO") as DocumentoTipo,
    escuelaId: doc.escuela.id,
    materiaIds: doc.materias.map((m) => m.id),
    profesorIds: doc.profesores.map((p) => p.id),
    cursos: toCourseRows(doc.cursos),
    palabrasClave: doc.palabrasClave ?? [],
    keywordInput: "",
  };
}

function validateDocEdit(state: DocEditState): string | null {
  if (state.titulo.trim().length < 3) return "El título debe tener al menos 3 caracteres.";
  if (!state.escuelaId) return "Seleccioná una escuela.";
  if (state.materiaIds.length === 0) return "Seleccioná al menos una materia.";
  if (state.cursos.length === 0) return "Agregá al menos un curso.";
  for (const row of state.cursos) {
    const year = Number(row.anioLectivo);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return "El año lectivo debe estar entre 2000 y 2100.";
    if (row.division.trim() && !row.anioCursada) return "Si indicás división, también indicá el curso.";
  }
  return null;
}

function toPayload(state: DocEditState): ActualizarDocumentoInput {
  const seen = new Set<string>();
  const cursos: CrearBorradorCursoInput[] = [];
  for (const row of state.cursos) {
    const anioLectivo = Number(row.anioLectivo);
    const anioCursada = row.anioCursada.trim() || undefined;
    const division = row.division.trim().toUpperCase() || undefined;
    const key = `${anioLectivo}|${anioCursada ?? ""}|${division ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cursos.push({
      anioLectivo,
      ...(anioCursada ? { anioCursada } : {}),
      ...(division ? { division } : {}),
    });
  }
  return {
    titulo: state.titulo.trim(),
    descripcion: state.descripcion.trim() || undefined,
    tipo: state.tipo,
    escuelaId: state.escuelaId,
    materiaIds: state.materiaIds,
    profesorIds: state.profesorIds,
    cursos,
    palabrasClave: state.palabrasClave,
  };
}

function RevisionContent() {
  const [tab, setTab] = useState<Tab>("documentos");
  const [data, setData] = useState<RevisionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [docFilter, setDocFilter] = useState<DocFilter>("pending");
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewReloadKey, setPreviewReloadKey] = useState(0);
  const [selectedMateriaId, setSelectedMateriaId] = useState<string | null>(null);
  const [selectedProfesorId, setSelectedProfesorId] = useState<string | null>(null);

  const [escuelas, setEscuelas] = useState<Escuela[]>([]);
  const [allMaterias, setAllMaterias] = useState<Materia[]>([]);
  const [allProfesores, setAllProfesores] = useState<Profesor[]>([]);

  const [editState, setEditState] = useState<DocEditState | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [publishing, setPublishing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [materiaNameDraft, setMateriaNameDraft] = useState("");
  const [profesorApellidoDraft, setProfesorApellidoDraft] = useState("");
  const [profesorNombreDraft, setProfesorNombreDraft] = useState("");
  const [mergeMateriaTarget, setMergeMateriaTarget] = useState("");
  const [mergeProfesorTarget, setMergeProfesorTarget] = useState("");
  const [catalogActionBusy, setCatalogActionBusy] = useState(false);
  const [confirmMergeMateriaOpen, setConfirmMergeMateriaOpen] = useState(false);
  const [confirmMergeProfesorOpen, setConfirmMergeProfesorOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [revision, escuelasData, materiasData, profesoresData] = await Promise.all([
        obtenerRevision(),
        listarEscuelas(),
        listarMaterias(),
        listarProfesores(),
      ]);
      setData(revision);
      setEscuelas(escuelasData);
      setAllMaterias(materiasData);
      setAllProfesores(profesoresData);
      setSelectedDocId((prev) => (prev && revision.documentos.some((d) => d.id === prev) ? prev : null));
      setSelectedMateriaId((prev) => {
        const next = prev && revision.materias.some((m) => m.id === prev) ? prev : null;
        const m = next ? revision.materias.find((x) => x.id === next) : null;
        setMateriaNameDraft(m?.nombre ?? "");
        setMergeMateriaTarget("");
        return next;
      });
      setSelectedProfesorId((prev) => {
        const next = prev && revision.profesores.some((p) => p.id === prev) ? prev : null;
        const p = next ? revision.profesores.find((x) => x.id === next) : null;
        setProfesorApellidoDraft(p?.apellido ?? "");
        setProfesorNombreDraft(p?.nombre ?? "");
        setMergeProfesorTarget("");
        return next;
      });
    } catch (e) {
      setError(errorMessage(e, "No se pudo cargar la cola de revisión."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const selectedDoc = useMemo(
    () => data?.documentos.find((d) => d.id === selectedDocId) ?? null,
    [data, selectedDocId],
  );
  const selectedMateria = useMemo(
    () => data?.materias.find((m) => m.id === selectedMateriaId) ?? null,
    [data, selectedMateriaId],
  );
  const selectedProfesor = useMemo(
    () => data?.profesores.find((p) => p.id === selectedProfesorId) ?? null,
    [data, selectedProfesorId],
  );

  const pendingDocCount = useMemo(
    () => data?.documentos.filter((d) => d.estado === "EN_REVISION").length ?? 0,
    [data],
  );
  const confirmedDocCount = useMemo(
    () => data?.documentos.filter((d) => d.estado === "ACTIVO").length ?? 0,
    [data],
  );
  const filteredDocuments = useMemo(() => {
    if (!data) return [];
    if (docFilter === "pending") return data.documentos.filter((d) => d.estado === "EN_REVISION");
    if (docFilter === "confirmed") return data.documentos.filter((d) => d.estado === "ACTIVO");
    return data.documentos;
  }, [data, docFilter]);

  const totalDocCount = data?.documentos.length ?? 0;
  const docFilterOptions: { id: DocFilter; label: string; count: number }[] = [
    { id: "all", label: "Todos", count: totalDocCount },
    { id: "pending", label: "Pendientes", count: pendingDocCount },
    { id: "confirmed", label: "Confirmados", count: confirmedDocCount },
  ];
  const docCountLabel =
    docFilter === "pending"
      ? filteredDocuments.length === 1
        ? "1 documento pendiente"
        : `${filteredDocuments.length} documentos pendientes`
      : docFilter === "confirmed"
        ? filteredDocuments.length === 1
          ? "1 documento confirmado"
          : `${filteredDocuments.length} documentos confirmados`
        : filteredDocuments.length === 1
          ? "1 documento en total"
          : `${filteredDocuments.length} documentos en total`;
  const emptyDocsLabel =
    docFilter === "pending"
      ? "No hay documentos pendientes de revisión."
      : docFilter === "confirmed"
        ? "No hay documentos confirmados."
        : "No hay documentos.";
  const canPublishSelectedDoc = selectedDoc?.estado === "EN_REVISION";
  const isSelectedDocConfirmed = selectedDoc?.estado === "ACTIVO";

  const handleDocFilterChange = (nextFilter: DocFilter) => {
    setDocFilter(nextFilter);
    if (!selectedDoc) return;
    const isVisible =
      nextFilter === "all" ||
      (nextFilter === "pending" && selectedDoc.estado === "EN_REVISION") ||
      (nextFilter === "confirmed" && selectedDoc.estado === "ACTIVO");
    if (!isVisible) {
      setSelectedDocId(null);
      setPreviewOpen(false);
    }
  };

  const openPreview = (documentoId: string) => {
    setSelectedDocId(documentoId);
    setPreviewOpen(true);
    setPreviewReloadKey((key) => key + 1);
  };

  const closePreview = () => {
    setPreviewOpen(false);
    setSelectedDocId(null);
  };

  const selectMateria = (materia: RevisionMateria) => {
    setSelectedMateriaId(materia.id);
    setMateriaNameDraft(materia.nombre);
    setMergeMateriaTarget("");
  };

  const selectProfesor = (profesor: RevisionProfesor) => {
    setSelectedProfesorId(profesor.id);
    setProfesorApellidoDraft(profesor.apellido);
    setProfesorNombreDraft(profesor.nombre ?? "");
    setMergeProfesorTarget("");
  };

  const openEdit = useCallback(async (doc: RevisionDocumento) => {
    setEditError(null);
    setLoadingEdit(true);
    try {
      const detail = await obtenerDocumento(doc.id);
      setEscuelas((prev) => (prev.some((e) => e.id === detail.escuela.id) ? prev : [...prev, detail.escuela]));
      setAllMaterias((prev) => {
        const known = new Set(prev.map((m) => m.id));
        const missing = detail.materias.filter((m) => !known.has(m.id)).map((m) => ({ id: m.id, nombre: m.nombre }));
        return missing.length > 0 ? [...prev, ...missing].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")) : prev;
      });
      setAllProfesores((prev) => {
        const known = new Set(prev.map((p) => p.id));
        const missing = detail.profesores
          .filter((p) => !known.has(p.id))
          .map((p) => ({ id: p.id, apellido: p.apellido, nombre: p.nombre }));
        return missing.length > 0
          ? [...prev, ...missing].sort((a, b) => formatProfesor(a.apellido, a.nombre).localeCompare(formatProfesor(b.apellido, b.nombre), "es"))
          : prev;
      });
      setEditState(buildEditState(detail));
    } catch (e) {
      toast.error(errorMessage(e, "No se pudo cargar el documento para editar."));
    } finally {
      setLoadingEdit(false);
    }
  }, []);

  const closeEdit = () => {
    if (savingEdit) return;
    setEditState(null);
    setEditError(null);
  };

  const saveEdit = async () => {
    if (!editState) return;
    const validation = validateDocEdit(editState);
    if (validation) {
      setEditError(validation);
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      await actualizarDocumento(editState.id, toPayload(editState));
      toast.success("Documento actualizado");
      setEditState(null);
      await load();
    } catch (e) {
      const msg = errorMessage(e, "No se pudo actualizar el documento.");
      setEditError(msg);
      toast.error(msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const handlePublish = async () => {
    if (!selectedDoc || selectedDoc.estado !== "EN_REVISION") return;
    setPublishing(true);
    try {
      await publicarDocumento(selectedDoc.id);
      toast.success("Documento publicado");
      setSelectedDocId(null);
      setPreviewOpen(false);
      await load();
    } catch (e) {
      toast.error(errorMessage(e, "No se pudo publicar el documento."));
    } finally {
      setPublishing(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedDoc) return;
    setDeleting(true);
    try {
      await eliminarDocumento(selectedDoc.id);
      toast.success("Documento dado de baja");
      setConfirmDeleteOpen(false);
      setSelectedDocId(null);
      setPreviewOpen(false);
      await load();
    } catch (e) {
      toast.error(errorMessage(e, "No se pudo dar de baja el documento."));
    } finally {
      setDeleting(false);
    }
  };

  const approveMateria = async () => {
    if (!selectedMateria) return;
    const nombre = materiaNameDraft.trim();
    if (!nombre) {
      toast.error("Ingresá un nombre para la materia.");
      return;
    }
    setCatalogActionBusy(true);
    try {
      await actualizarMateria(selectedMateria.id, nombre);
      toast.success("Materia aprobada");
      await load();
    } catch (e) {
      toast.error(errorMessage(e, "No se pudo aprobar la materia."));
    } finally {
      setCatalogActionBusy(false);
    }
  };

  const mergeMateria = async () => {
    if (!selectedMateria || !mergeMateriaTarget) return;
    setCatalogActionBusy(true);
    try {
      await fusionarMateria(selectedMateria.id, mergeMateriaTarget);
      toast.success("Materia fusionada");
      setConfirmMergeMateriaOpen(false);
      setSelectedMateriaId(null);
      await load();
    } catch (e) {
      toast.error(errorMessage(e, "No se pudo fusionar la materia."));
    } finally {
      setCatalogActionBusy(false);
    }
  };

  const approveProfesor = async () => {
    if (!selectedProfesor) return;
    const apellido = profesorApellidoDraft.trim();
    if (!apellido) {
      toast.error("Ingresá el apellido del profesor.");
      return;
    }
    setCatalogActionBusy(true);
    try {
      await actualizarProfesor(selectedProfesor.id, {
        apellido,
        nombre: profesorNombreDraft.trim() || undefined,
      });
      toast.success("Profesor aprobado");
      await load();
    } catch (e) {
      toast.error(errorMessage(e, "No se pudo aprobar el profesor."));
    } finally {
      setCatalogActionBusy(false);
    }
  };

  const mergeProfesor = async () => {
    if (!selectedProfesor || !mergeProfesorTarget) return;
    setCatalogActionBusy(true);
    try {
      await fusionarProfesor(selectedProfesor.id, mergeProfesorTarget);
      toast.success("Profesor fusionado");
      setConfirmMergeProfesorOpen(false);
      setSelectedProfesorId(null);
      await load();
    } catch (e) {
      toast.error(errorMessage(e, "No se pudo fusionar el profesor."));
    } finally {
      setCatalogActionBusy(false);
    }
  };

  const mergeMateriaTargetName = allMaterias.find((m) => m.id === mergeMateriaTarget)?.nombre ?? "";
  const mergeProfesorTargetName = (() => {
    const p = allProfesores.find((x) => x.id === mergeProfesorTarget);
    return p ? formatProfesor(p.apellido, p.nombre) : "";
  })();

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <header>
          <h1 className="text-2xl font-semibold text-slate-900">Revisión</h1>
          <p className="mt-1 text-sm text-slate-600">
            Revisá documentos pendientes y catálogos creados por profesores.
          </p>
        </header>

        <TabBar active={tab} onChange={setTab} />

        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4" role="alert">
            <p className="text-sm font-medium text-red-800">No se pudo cargar la revisión.</p>
            <p className="mt-1 text-sm text-red-700">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-3 inline-flex items-center justify-center rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-400"
            >
              Reintentar
            </button>
          </div>
        ) : null}

        {loading ? <Skeleton /> : null}

        {!loading && !error && data && tab === "documentos" ? (
          <section id="panel-documentos" role="tabpanel" aria-labelledby="tab-documentos">
            <div className={previewOpen && selectedDoc ? "flex flex-col gap-4 lg:flex-row lg:items-start" : "space-y-4"}>
              <div className="min-w-0 flex-1 space-y-4">
                <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar documentos por estado">
                  {docFilterOptions.map((option) => {
                    const selected = docFilter === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleDocFilterChange(option.id)}
                        className={[
                          "rounded-md px-4 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-slate-400",
                          selected ? "bg-slate-900 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100",
                        ].join(" ")}
                      >
                        {option.label} ({option.count})
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canPublishSelectedDoc || publishing}
                    onClick={() => void handlePublish()}
                    className="inline-flex items-center justify-center rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {publishing ? "Publicando..." : "Publicar"}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedDoc || loadingEdit}
                    onClick={() => selectedDoc && void openEdit(selectedDoc)}
                    className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loadingEdit ? "Cargando..." : "Editar"}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedDoc}
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex items-center justify-center rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Eliminar
                  </button>
                  <button
                    type="button"
                    disabled={!selectedDoc}
                    onClick={() => selectedDoc && openPreview(selectedDoc.id)}
                    className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Abrir ficha
                  </button>
                  <span className="ml-auto text-sm text-slate-600" aria-live="polite">
                    {docCountLabel}
                  </span>
                </div>

                {isSelectedDocConfirmed ? (
                  <p className="text-sm text-slate-600">Documento confirmado: los cambios se publican al guardar.</p>
                ) : null}

                {filteredDocuments.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
                    <p className="text-base font-medium text-slate-900">{emptyDocsLabel}</p>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200">
                        <caption className="sr-only">Documentos</caption>
                        <thead className="bg-slate-50">
                          <tr>
                            <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Título</th>
                            <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Escuela</th>
                            <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Materias</th>
                            <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Cursos</th>
                            <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Actualizado</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {filteredDocuments.map((doc) => {
                            const selected = doc.id === selectedDocId;
                            return (
                              <tr
                                key={doc.id}
                                tabIndex={0}
                                aria-selected={selected}
                                className={[
                                  "cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400",
                                  selected ? "bg-slate-100" : "hover:bg-slate-50",
                                ].join(" ")}
                                onClick={() => setSelectedDocId(doc.id)}
                                onDoubleClick={() => openPreview(doc.id)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setSelectedDocId(doc.id);
                                  }
                                }}
                              >
                                <td className="px-3 py-3 text-sm font-medium text-slate-900">
                                  <span className="block">{doc.titulo}</span>
                                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span className="text-xs font-normal text-slate-500">{formatTipo(doc.tipo)}</span>
                                    <Badge>{formatDocEstadoLabel(doc.estado)}</Badge>
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-sm text-slate-700">{doc.escuela.sigla || doc.escuela.nombre}</td>
                                <td className="px-3 py-3 text-sm text-slate-700">
                                  <div className="flex flex-wrap gap-1">
                                    {doc.materias.length > 0 ? doc.materias.map((m) => <Badge key={m.id}>{m.nombre}</Badge>) : <span className="text-slate-500">-</span>}
                                  </div>
                                </td>
                                <td className="px-3 py-3 text-sm text-slate-700">
                                  <div className="flex flex-wrap gap-1">
                                    {doc.cursos.length > 0 ? doc.cursos.map((c, i) => <Badge key={`${doc.id}-${i}`}>{formatCurso(c)}</Badge>) : <span className="text-slate-500">-</span>}
                                  </div>
                                </td>
                                <td className="whitespace-nowrap px-3 py-3 text-sm text-slate-700">{formatDate(doc.updatedAt)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                <p className="text-xs text-slate-500">Tip: hacé clic para seleccionar y doble clic para abrir la vista previa.</p>
              </div>
              {previewOpen && selectedDoc ? (
                <DocumentPreviewPanel
                  key={selectedDoc.id}
                  documentoId={selectedDoc.id}
                  titulo={selectedDoc.titulo}
                  estado={selectedDoc.estado}
                  reloadSignal={previewReloadKey}
                  onClose={closePreview}
                />
              ) : null}
            </div>
          </section>
        ) : null}
        {!loading && !error && data && tab === "materias" ? (
          <section id="panel-materias" role="tabpanel" aria-labelledby="tab-materias" className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-sm font-medium text-slate-900">Materia seleccionada</p>
              {selectedMateria ? (
                <div className="mt-3 space-y-3">
                  <div>
                    <label htmlFor="materia-nombre" className="block text-sm font-medium text-slate-700">Nombre</label>
                    <input
                      id="materia-nombre"
                      type="text"
                      value={materiaNameDraft}
                      onChange={(e) => setMateriaNameDraft(e.target.value)}
                      className="mt-1 w-full max-w-md rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                    />
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <button
                      type="button"
                      disabled={catalogActionBusy}
                      onClick={() => void approveMateria()}
                      className="inline-flex items-center justify-center rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {catalogActionBusy ? "Guardando..." : "Aprobar"}
                    </button>
                    <div className="min-w-[16rem]">
                      <label htmlFor="materia-fusion-destino" className="block text-sm font-medium text-slate-700">Fusionar en</label>
                      <select
                        id="materia-fusion-destino"
                        value={mergeMateriaTarget}
                        onChange={(e) => setMergeMateriaTarget(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                      >
                        <option value="">Seleccionar materia destino</option>
                        {allMaterias.filter((m) => m.id !== selectedMateria.id).map((m) => (
                          <option key={m.id} value={m.id}>{m.nombre}</option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={catalogActionBusy || !mergeMateriaTarget}
                      onClick={() => setConfirmMergeMateriaOpen(true)}
                      className="inline-flex items-center justify-center rounded-md border border-amber-300 bg-white px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Fusionar
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-600">Seleccioná una materia de la lista para aprobarla o fusionarla.</p>
              )}
            </div>

            {data.materias.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
                <p className="text-base font-medium text-slate-900">No hay materias pendientes de revisión.</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                {data.materias.map((materia) => {
                  const selected = materia.id === selectedMateriaId;
                  return (
                    <li key={materia.id}>
                      <button
                        type="button"
                        onClick={() => selectMateria(materia)}
                        className={[
                          "flex w-full items-center justify-between gap-3 px-4 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400",
                          selected ? "bg-slate-100" : "hover:bg-slate-50",
                        ].join(" ")}
                        aria-pressed={selected}
                      >
                        <span className="text-sm font-medium text-slate-900">{materia.nombre}</span>
                        {materia.pendienteRevision ? <Badge>Pendiente</Badge> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : null}

        {!loading && !error && data && tab === "profesores" ? (
          <section id="panel-profesores" role="tabpanel" aria-labelledby="tab-profesores" className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-sm font-medium text-slate-900">Profesor seleccionado</p>
              {selectedProfesor ? (
                <div className="mt-3 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2 max-w-2xl">
                    <div>
                      <label htmlFor="profesor-apellido" className="block text-sm font-medium text-slate-700">Apellido</label>
                      <input
                        id="profesor-apellido"
                        type="text"
                        value={profesorApellidoDraft}
                        onChange={(e) => setProfesorApellidoDraft(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                      />
                    </div>
                    <div>
                      <label htmlFor="profesor-nombre" className="block text-sm font-medium text-slate-700">Nombre (opcional)</label>
                      <input
                        id="profesor-nombre"
                        type="text"
                        value={profesorNombreDraft}
                        onChange={(e) => setProfesorNombreDraft(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <button
                      type="button"
                      disabled={catalogActionBusy}
                      onClick={() => void approveProfesor()}
                      className="inline-flex items-center justify-center rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {catalogActionBusy ? "Guardando..." : "Aprobar"}
                    </button>
                    <div className="min-w-[16rem]">
                      <label htmlFor="profesor-fusion-destino" className="block text-sm font-medium text-slate-700">Fusionar en</label>
                      <select
                        id="profesor-fusion-destino"
                        value={mergeProfesorTarget}
                        onChange={(e) => setMergeProfesorTarget(e.target.value)}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                      >
                        <option value="">Seleccionar profesor destino</option>
                        {allProfesores.filter((p) => p.id !== selectedProfesor.id).map((p) => (
                          <option key={p.id} value={p.id}>{formatProfesor(p.apellido, p.nombre)}</option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={catalogActionBusy || !mergeProfesorTarget}
                      onClick={() => setConfirmMergeProfesorOpen(true)}
                      className="inline-flex items-center justify-center rounded-md border border-amber-300 bg-white px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Fusionar
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-600">Seleccioná un profesor de la lista para aprobarlo o fusionarlo.</p>
              )}
            </div>

            {data.profesores.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
                <p className="text-base font-medium text-slate-900">No hay profesores pendientes de revisión.</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                {data.profesores.map((profesor) => {
                  const selected = profesor.id === selectedProfesorId;
                  return (
                    <li key={profesor.id}>
                      <button
                        type="button"
                        onClick={() => selectProfesor(profesor)}
                        className={[
                          "flex w-full items-center justify-between gap-3 px-4 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400",
                          selected ? "bg-slate-100" : "hover:bg-slate-50",
                        ].join(" ")}
                        aria-pressed={selected}
                      >
                        <span className="text-sm font-medium text-slate-900">{formatProfesor(profesor.apellido, profesor.nombre)}</span>
                        {profesor.pendienteRevision ? <Badge>Pendiente</Badge> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onOpenChange={(open) => { if (!deleting) setConfirmDeleteOpen(open); }}
        title="Dar de baja documento"
        description={selectedDoc ? `Se va a dar de baja el documento «${selectedDoc.titulo}» y dejará de aparecer en la búsqueda.` : ""}
        confirmLabel="Dar de baja"
        destructive
        isConfirming={deleting}
        onConfirm={() => void handleDelete()}
      />

      <ConfirmDialog
        open={confirmMergeMateriaOpen}
        onOpenChange={(open) => { if (!catalogActionBusy) setConfirmMergeMateriaOpen(open); }}
        title="Fusionar materia"
        description={selectedMateria && mergeMateriaTargetName ? `Se va a fusionar «${selectedMateria.nombre}» en «${mergeMateriaTargetName}». Las referencias pasarán al catálogo destino.` : ""}
        confirmLabel="Fusionar"
        isConfirming={catalogActionBusy}
        onConfirm={() => void mergeMateria()}
      />

      <ConfirmDialog
        open={confirmMergeProfesorOpen}
        onOpenChange={(open) => { if (!catalogActionBusy) setConfirmMergeProfesorOpen(open); }}
        title="Fusionar profesor"
        description={selectedProfesor && mergeProfesorTargetName ? `Se va a fusionar «${formatProfesor(selectedProfesor.apellido, selectedProfesor.nombre)}» en «${mergeProfesorTargetName}». Las referencias pasarán al catálogo destino.` : ""}
        confirmLabel="Fusionar"
        isConfirming={catalogActionBusy}
        onConfirm={() => void mergeProfesor()}
      />

      {editState ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-doc-title">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-lg border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="edit-doc-title" className="text-lg font-semibold text-slate-900">Editar documento</h2>
                <p className="mt-1 text-sm text-slate-600">Revisá los datos antes de publicar.</p>
              </div>
              <button
                type="button"
                onClick={closeEdit}
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                Cerrar
              </button>
            </div>

            {editError ? (
              <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
                {editError}
              </div>
            ) : null}

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label htmlFor="edit-titulo" className="block text-sm font-medium text-slate-700">Título</label>
                <input
                  id="edit-titulo"
                  type="text"
                  value={editState.titulo}
                  onChange={(e) => setEditState((s) => s ? { ...s, titulo: e.target.value } : s)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
              </div>

              <div>
                <label htmlFor="edit-tipo" className="block text-sm font-medium text-slate-700">Tipo</label>
                <select
                  id="edit-tipo"
                  value={editState.tipo}
                  onChange={(e) => setEditState((s) => s ? { ...s, tipo: e.target.value as DocumentoTipo } : s)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  {TIPO_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-escuela" className="block text-sm font-medium text-slate-700">Escuela</label>
                <select
                  id="edit-escuela"
                  value={editState.escuelaId}
                  onChange={(e) => setEditState((s) => s ? { ...s, escuelaId: e.target.value } : s)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  <option value="">Seleccionar escuela</option>
                  {escuelas.map((esc) => (
                    <option key={esc.id} value={esc.id}>{esc.sigla ? `${esc.sigla} - ${esc.nombre}` : esc.nombre}</option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="edit-descripcion" className="block text-sm font-medium text-slate-700">Descripción (opcional)</label>
                <textarea
                  id="edit-descripcion"
                  value={editState.descripcion}
                  onChange={(e) => setEditState((s) => s ? { ...s, descripcion: e.target.value } : s)}
                  rows={3}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
              </div>
            </div>

            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <fieldset className="rounded-md border border-slate-200 p-3">
                <legend className="px-1 text-sm font-medium text-slate-700">Materias</legend>
                <div className="mt-2 max-h-48 space-y-2 overflow-auto pr-1">
                  {allMaterias.map((m) => {
                    const checked = editState.materiaIds.includes(m.id);
                    return (
                      <label key={m.id} className="flex items-center gap-2 text-sm text-slate-800">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setEditState((s) => {
                              if (!s) return s;
                              const next = e.target.checked
                                ? [...s.materiaIds, m.id]
                                : s.materiaIds.filter((id) => id !== m.id);
                              return { ...s, materiaIds: next };
                            });
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400"
                        />
                        <span>{m.nombre}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="rounded-md border border-slate-200 p-3">
                <legend className="px-1 text-sm font-medium text-slate-700">Profesores (opcional)</legend>
                <div className="mt-2 max-h-48 space-y-2 overflow-auto pr-1">
                  {allProfesores.map((p) => {
                    const checked = editState.profesorIds.includes(p.id);
                    const label = formatProfesor(p.apellido, p.nombre);
                    return (
                      <label key={p.id} className="flex items-center gap-2 text-sm text-slate-800">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setEditState((s) => {
                              if (!s) return s;
                              const next = e.target.checked
                                ? [...s.profesorIds, p.id]
                                : s.profesorIds.filter((id) => id !== p.id);
                              return { ...s, profesorIds: next };
                            });
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400"
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            </div>

            <div className="mt-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-slate-700">Cursos</p>
                <button
                  type="button"
                  onClick={() => setEditState((s) => s ? { ...s, cursos: [...s.cursos, { anioLectivo: String(new Date().getFullYear()), anioCursada: "", division: "" }] } : s)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  Agregar curso
                </button>
              </div>
              <div className="mt-2 space-y-2">
                {editState.cursos.map((row, index) => (
                  <div key={index} className="grid gap-2 rounded-md border border-slate-200 p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                    <div>
                      <label htmlFor={`curso-anio-${index}`} className="block text-xs font-medium text-slate-600">Año lectivo</label>
                      <input
                        id={`curso-anio-${index}`}
                        type="number"
                        min={2000}
                        max={2100}
                        value={row.anioLectivo}
                        onChange={(e) => {
                          const value = e.target.value;
                          setEditState((s) => {
                            if (!s) return s;
                            const next = [...s.cursos];
                            next[index] = { ...next[index], anioLectivo: value };
                            return { ...s, cursos: next };
                          });
                        }}
                        className="mt-1 w-full rounded-md border border-slate-300 px-2 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                      />
                    </div>
                    <div>
                      <label htmlFor={`curso-cursada-${index}`} className="block text-xs font-medium text-slate-600">Curso (1-6)</label>
                      <select
                        id={`curso-cursada-${index}`}
                        value={row.anioCursada}
                        onChange={(e) => {
                          const value = e.target.value;
                          setEditState((s) => {
                            if (!s) return s;
                            const next = [...s.cursos];
                            next[index] = { ...next[index], anioCursada: value, ...(value ? {} : { division: "" }) };
                            return { ...s, cursos: next };
                          });
                        }}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                      >
                        {CURSO_OPTIONS.map((opt) => (
                          <option key={opt || "none"} value={opt}>{opt ? `${opt}°` : "Sin curso (año completo)"}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`curso-division-${index}`} className="block text-xs font-medium text-slate-600">División (opcional)</label>
                      <input
                        id={`curso-division-${index}`}
                        type="text"
                        maxLength={10}
                        value={row.division}
                        onChange={(e) => {
                          const value = e.target.value.toUpperCase();
                          setEditState((s) => {
                            if (!s) return s;
                            const next = [...s.cursos];
                            next[index] = { ...next[index], division: value };
                            return { ...s, cursos: next };
                          });
                        }}
                        placeholder="Ej.: A"
                        className="mt-1 w-full rounded-md border border-slate-300 px-2 py-2 text-sm uppercase text-slate-900 placeholder:normal-case focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() => setEditState((s) => {
                          if (!s) return s;
                          const next = s.cursos.filter((_, i) => i !== index);
                          return { ...s, cursos: next.length > 0 ? next : s.cursos };
                        })}
                        disabled={editState.cursos.length === 1}
                        className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5">
              <label htmlFor="edit-palabras" className="block text-sm font-medium text-slate-700">Palabras clave</label>
              <div className="mt-1 flex gap-2">
                <input
                  id="edit-palabras"
                  type="text"
                  value={editState.keywordInput}
                  onChange={(e) => setEditState((s) => s ? { ...s, keywordInput: e.target.value } : s)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const value = editState.keywordInput.trim();
                      if (!value) return;
                      setEditState((s) => {
                        if (!s) return s;
                        const exists = s.palabrasClave.some((k) => k.toLowerCase() === value.toLowerCase());
                        if (exists) return { ...s, keywordInput: "" };
                        return { ...s, palabrasClave: [...s.palabrasClave, value], keywordInput: "" };
                      });
                    }
                  }}
                  placeholder="Escribí y presioná Enter"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
                <button
                  type="button"
                  onClick={() => {
                    const value = editState.keywordInput.trim();
                    if (!value) return;
                    setEditState((s) => {
                      if (!s) return s;
                      const exists = s.palabrasClave.some((k) => k.toLowerCase() === value.toLowerCase());
                      if (exists) return { ...s, keywordInput: "" };
                      return { ...s, palabrasClave: [...s.palabrasClave, value], keywordInput: "" };
                    });
                  }}
                  className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  Agregar
                </button>
              </div>
              {editState.palabrasClave.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {editState.palabrasClave.map((kw) => (
                    <span key={kw} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">
                      {kw}
                      <button
                        type="button"
                        onClick={() => setEditState((s) => s ? { ...s, palabrasClave: s.palabrasClave.filter((k) => k !== kw) } : s)}
                        className="rounded-full px-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400"
                        aria-label={`Quitar palabra clave ${kw}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">Opcional. Ayudan a encontrar el documento.</p>
              )}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={closeEdit}
                disabled={savingEdit}
                className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void saveEdit()}
                disabled={savingEdit}
                className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {savingEdit ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}

export default function RevisionPage() {
  return (
    <RoleGuard allowedRoles={["ADMIN"]}>
      <RevisionContent />
    </RoleGuard>
  );
}
