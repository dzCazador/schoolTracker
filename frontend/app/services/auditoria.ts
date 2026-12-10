import { API_URL, ApiError } from "./api";
import { clearSession, getExpiredSessionMessage, getSession } from "./session";

export type AuditoriaUsuario = {
  id: string;
  usuario: string;
  rol: "ADMIN" | "PROFESOR";
} | null;

export type AuditoriaItem = {
  id: string;
  accion: string;
  entidad: string;
  entidadId: string | null;
  detalle: Record<string, unknown> | null;
  creadoAt: string;
  usuario: AuditoriaUsuario;
};

export type AuditoriaMeta = {
  total: number;
  limit: number;
  offset: number;
};

export type AuditoriaResponse = {
  data: AuditoriaItem[];
  meta: AuditoriaMeta;
};

export type AuditoriaFiltros = {
  entidad?: string;
  usuarioId?: string;
  desde?: string;
  hasta?: string;
  limit?: number;
  offset?: number;
};

type AuditoriaEnvelope = {
  success?: boolean;
  data?: AuditoriaItem[];
  meta?: Partial<AuditoriaMeta>;
  code?: string;
  message?: string | string[];
};

function normalizeMessage(message: unknown, fallback: string): string {
  if (typeof message === "string" && message.trim()) return message;
  if (Array.isArray(message)) {
    const parts = message.filter((part): part is string => typeof part === "string" && part.trim().length > 0);
    if (parts.length > 0) return parts.join(". ");
  }
  return fallback;
}

export async function listarAuditoria(filtros: AuditoriaFiltros = {}): Promise<AuditoriaResponse> {
  const params = new URLSearchParams();
  if (filtros.entidad) params.set("entidad", filtros.entidad);
  if (filtros.usuarioId) params.set("usuarioId", filtros.usuarioId);
  if (filtros.desde) params.set("desde", filtros.desde);
  if (filtros.hasta) params.set("hasta", filtros.hasta);
  params.set("limit", String(filtros.limit ?? 50));
  params.set("offset", String(filtros.offset ?? 0));

  const path = `/api/auditoria?${params.toString()}`;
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
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "No se pudo conectar con el servidor.");
  }

  let payload: AuditoriaEnvelope | null = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      payload = (await response.json()) as AuditoriaEnvelope;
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
  return {
    data,
    meta: {
      total: typeof payload?.meta?.total === "number" ? payload.meta.total : data.length,
      limit: typeof payload?.meta?.limit === "number" ? payload.meta.limit : (filtros.limit ?? 50),
      offset: typeof payload?.meta?.offset === "number" ? payload.meta.offset : (filtros.offset ?? 0),
    },
  };
}
