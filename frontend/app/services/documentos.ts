import { apiFetch, API_URL, ApiError } from "./api";
import { clearSession, getExpiredSessionMessage, getSession } from "./session";

export type DocumentoTipo =
  | "FOTOCOPIA"
  | "TRABAJO_PRACTICO"
  | "PROPUESTA"
  | "CRONOGRAMA"
  | "INSTITUCIONAL"
  | "OTRO";

export type DocumentoEstado = "ACTIVO" | "EN_REVISION" | "PENDIENTE_CARGA" | "ELIMINADO";

export type DocumentoEscuela = {
  id: string;
  nombre: string;
  sigla: string;
};

export type DocumentoMateria = {
  id: string;
  nombre: string;
};

export type DocumentoProfesor = {
  id: string;
  apellido: string;
  nombre: string | null;
};

export type DocumentoCurso = {
  anioLectivo: number;
  anioCursada: string | null;
  division: string | null;
};

export type DocumentoResumen = {
  id: string;
  titulo: string;
  descripcion: string | null;
  tipo: DocumentoTipo | string;
  estado: DocumentoEstado | string;
  escuela: DocumentoEscuela;
  materias: DocumentoMateria[];
  profesores: DocumentoProfesor[];
  cursos: DocumentoCurso[];
  updatedAt: string;
  archivosCount: number;
};

export type BuscarDocumentosMeta = {
  total: number;
  limit: number;
  offset: number;
};

export type BuscarDocumentosResult = {
  data: DocumentoResumen[];
  meta: BuscarDocumentosMeta;
};

export type BuscarDocumentosParams = {
  q?: string;
  anioLectivo?: number;
  curso?: string;
  division?: string;
  limit?: number;
  offset?: number;
};

type BuscarEnvelope = {
  success?: boolean;
  data?: DocumentoResumen[];
  meta?: Partial<BuscarDocumentosMeta>;
  code?: string;
  message?: string | string[];
};

export type DocumentoArchivo = {
  id: string;
  nombreOriginal: string;
  mimeType: string;
  tamanioBytes: number;
  orden: number;
  createdAt?: string;
  updatedAt?: string;
};

export type DocumentoDetalle = {
  id: string;
  titulo: string;
  descripcion: string | null;
  tipo: DocumentoTipo | string;
  estado: DocumentoEstado | string;
  declaracionCatedra?: boolean;
  palabrasClave?: string[];
  escuela: DocumentoEscuela;
  materias: DocumentoMateria[];
  profesores: DocumentoProfesor[];
  cursos: DocumentoCurso[];
  archivos: DocumentoArchivo[];
  createdAt?: string;
  updatedAt: string;
};

export type CrearBorradorArchivoInput = {
  nombre: string;
  tamanioBytes: number;
  mimeType: string;
  sha256: string;
};

export type CrearBorradorCursoInput = {
  anioLectivo: number;
  anioCursada?: string;
  division?: string;
};

export type CrearBorradorInput = {
  titulo: string;
  descripcion?: string;
  escuelaId: string;
  tipo: DocumentoTipo;
  materiaIds: string[];
  cursos: CrearBorradorCursoInput[];
  profesorIds?: string[];
  palabrasClave?: string[];
  declaracionCatedra: true;
  archivos: CrearBorradorArchivoInput[];
};

export type BorradorArchivoRespuesta = {
  archivoId: string;
  claveStorage?: string;
  uploadUrl: string;
  token?: string;
  expiresAt?: string;
};

export type CrearBorradorRespuesta = {
  documentoId: string;
  archivos: BorradorArchivoRespuesta[];
};

export type ConfirmarDocumentoRespuesta = {
  documentoId?: string;
  id?: string;
  estado?: DocumentoEstado | string;
  archivosConfirmados?: number;
} & Partial<DocumentoDetalle>;

export type DescargaArchivoRespuesta = {
  documentoId: string;
  archivoId: string;
  nombreOriginal: string;
  mimeType: string;
  tamanioBytes: number;
  url?: string;
  downloadUrl?: string;
  expiresAt?: string;
};

function normalizeMessage(message: unknown, fallback: string): string {
  if (typeof message === "string" && message.trim()) return message;
  if (Array.isArray(message)) {
    const parts = message.filter((part): part is string => typeof part === "string" && part.trim().length > 0);
    if (parts.length > 0) return parts.join(". ");
  }
  return fallback;
}

export async function buscarDocumentos(
  params: BuscarDocumentosParams,
  signal?: AbortSignal,
): Promise<BuscarDocumentosResult> {
  const searchParams = new URLSearchParams();
  const q = params.q?.trim();
  if (q) searchParams.set("q", q);
  if (params.anioLectivo !== undefined) searchParams.set("anioLectivo", String(params.anioLectivo));
  if (params.curso) searchParams.set("curso", params.curso);
  if (params.division) searchParams.set("division", params.division);
  searchParams.set("limit", String(params.limit ?? 20));
  searchParams.set("offset", String(params.offset ?? 0));

  const path = `/api/documentos/buscar?${searchParams.toString()}`;
  const token = getSession()?.accessToken ?? null;
  if (!token) {
    throw new ApiError(401, "UNAUTHENTICATED", "No hay una sesión activa.");
  }

  const base = (API_URL ?? "").replace(/\/+$/, "");
  const url = `${base}/${path.replace(/^\/+/, "")}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError(0, "NETWORK_ERROR", "No se pudo conectar con el servidor.");
  }

  let payload: BuscarEnvelope | null = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      payload = (await response.json()) as BuscarEnvelope;
    } catch {
      payload = null;
    }
  }

  if (response.status === 401) {
    clearSession();
    const message = getExpiredSessionMessage();
    const paramsOut = new URLSearchParams({ reason: "expired", message });
    if (typeof window !== "undefined") {
      // Hard navigation is intentional: this runs outside React (API layer) on 401.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/login?${paramsOut.toString()}`);
    }
    throw new ApiError(401, "UNAUTHENTICATED", message);
  }

  if (!response.ok || payload?.success === false) {
    const code = typeof payload?.code === "string" && payload.code ? payload.code : "REQUEST_FAILED";
    const fallback =
      response.status === 403
        ? "No tenés permiso para esta acción"
        : "Ocurrió un error. Intentá de nuevo.";
    const message = normalizeMessage(payload?.message, fallback);
    throw new ApiError(response.status, code, message);
  }

  const data = Array.isArray(payload?.data) ? payload.data : [];
  const meta: BuscarDocumentosMeta = {
    total: typeof payload?.meta?.total === "number" ? payload.meta.total : data.length,
    limit: typeof payload?.meta?.limit === "number" ? payload.meta.limit : (params.limit ?? 20),
    offset: typeof payload?.meta?.offset === "number" ? payload.meta.offset : (params.offset ?? 0),
  };

  return { data, meta };
}

export async function crearBorradorDocumento(input: CrearBorradorInput): Promise<CrearBorradorRespuesta> {
  return apiFetch<CrearBorradorRespuesta>("/api/documentos/borradores", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function confirmarDocumento(documentoId: string): Promise<ConfirmarDocumentoRespuesta> {
  return apiFetch<ConfirmarDocumentoRespuesta>(`/api/documentos/${encodeURIComponent(documentoId)}/confirmar`, {
    method: "POST",
  });
}

export async function obtenerDocumento(documentoId: string): Promise<DocumentoDetalle> {
  return apiFetch<DocumentoDetalle>(`/api/documentos/${encodeURIComponent(documentoId)}`);
}

export async function obtenerDescargaArchivo(
  documentoId: string,
  archivoId: string,
): Promise<DescargaArchivoRespuesta> {
  return apiFetch<DescargaArchivoRespuesta>(
    `/api/documentos/${encodeURIComponent(documentoId)}/archivos/${encodeURIComponent(archivoId)}/descarga`,
  );
}

export type RevisionDocumento = {
  id: string;
  titulo: string;
  tipo: DocumentoTipo | string;
  estado: DocumentoEstado | string;
  updatedAt: string;
  escuela: DocumentoEscuela;
  materias: DocumentoMateria[];
  cursos: DocumentoCurso[];
};

export type RevisionMateria = {
  id: string;
  nombre: string;
  pendienteRevision: boolean;
};

export type RevisionProfesor = {
  id: string;
  apellido: string;
  nombre: string | null;
  pendienteRevision: boolean;
};

export type RevisionResponse = {
  documentos: RevisionDocumento[];
  materias: RevisionMateria[];
  profesores: RevisionProfesor[];
};

export type ActualizarDocumentoInput = {
  titulo?: string;
  descripcion?: string;
  tipo?: DocumentoTipo;
  escuelaId?: string;
  materiaIds?: string[];
  cursos?: CrearBorradorCursoInput[];
  profesorIds?: string[];
  palabrasClave?: string[];
};

export async function obtenerRevision(): Promise<RevisionResponse> {
  return apiFetch<RevisionResponse>("/api/revision");
}

export async function actualizarDocumento(
  id: string,
  input: ActualizarDocumentoInput,
): Promise<DocumentoDetalle> {
  return apiFetch<DocumentoDetalle>(`/api/documentos/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function publicarDocumento(id: string): Promise<DocumentoDetalle> {
  return apiFetch<DocumentoDetalle>(`/api/documentos/${encodeURIComponent(id)}/publicar`, {
    method: "POST",
  });
}

export async function eliminarDocumento(id: string): Promise<{ id: string; estado: string }> {
  return apiFetch<{ id: string; estado: string }>(`/api/documentos/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
