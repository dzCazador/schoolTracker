import { clearSession, getExpiredSessionMessage, getSession } from "./session";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

export function apiUrl(path: string): string {
  return `${API_URL}/${path.replace(/^\/+/, "")}`;
}

export type ApiEnvelope<T> = {
  success: boolean;
  data?: T;
  meta?: unknown;
  code?: string;
  message?: string | string[];
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

type ApiFetchOptions = Omit<RequestInit, "headers"> & {
  auth?: boolean;
  headers?: HeadersInit;
};

function normalizeMessage(message: unknown, fallback: string): string {
  if (typeof message === "string" && message.trim()) return message;
  if (Array.isArray(message)) {
    const parts = message.filter((part): part is string => typeof part === "string" && part.trim().length > 0);
    if (parts.length > 0) return parts.join(". ");
  }
  return fallback;
}

function redirectToExpiredLogin(): never {
  clearSession();
  const message = getExpiredSessionMessage();
  const params = new URLSearchParams({ reason: "expired", message });
  if (typeof window !== "undefined") {
    // Hard navigation is intentional: this runs outside React (API layer) on 401.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/login?${params.toString()}`);
  }
  throw new ApiError(401, "UNAUTHENTICATED", message);
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { auth = true, headers, ...init } = options;
  const token = getSession()?.accessToken ?? null;

  if (auth && !token) {
    throw new ApiError(401, "UNAUTHENTICATED", "No hay una sesión activa.");
  }

  const requestHeaders = new Headers(headers);
  if (init.body !== undefined && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }
  if (auth && token) {
    requestHeaders.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(apiUrl(path), { ...init, headers: requestHeaders });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "No se pudo conectar con el servidor.");
  }

  let payload: ApiEnvelope<T> | null = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      payload = (await response.json()) as ApiEnvelope<T>;
    } catch {
      payload = null;
    }
  }

  if (response.status === 401 && auth) {
    redirectToExpiredLogin();
  }

  if (!response.ok) {
    const code = typeof payload?.code === "string" && payload.code ? payload.code : "REQUEST_FAILED";
    const fallback =
      response.status === 403
        ? "No tenés permiso para esta acción"
        : "Ocurrió un error. Intentá de nuevo.";
    const message = normalizeMessage(payload?.message, fallback);
    throw new ApiError(response.status, code, message);
  }

  if (payload && payload.success === false) {
    const code = typeof payload.code === "string" && payload.code ? payload.code : "REQUEST_FAILED";
    const message = normalizeMessage(payload.message, "Ocurrió un error. Intentá de nuevo.");
    throw new ApiError(response.status, code, message);
  }

  return (payload?.data as T) ?? (undefined as T);
}
