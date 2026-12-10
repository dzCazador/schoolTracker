"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RoleGuard } from "../../../components/role-guard";
import { ApiError } from "../../../services/api";
import {
  listarAuditoria,
  type AuditoriaItem,
  type AuditoriaMeta,
} from "../../../services/auditoria";
import { listarUsuarios, type Usuario } from "../../../services/usuarios";

const PAGE_SIZE = 50;

const ENTITY_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "Todas las entidades" },
  { value: "User", label: "Usuario" },
  { value: "Subject", label: "Materia" },
  { value: "Teacher", label: "Profesor" },
  { value: "Document", label: "Documento" },
  { value: "DocumentFile", label: "Archivo" },
];

const ENTITY_LABELS: Record<string, string> = {
  User: "Usuario",
  Subject: "Materia",
  Teacher: "Profesor",
  Document: "Documento",
  DocumentFile: "Archivo",
};

const ACTION_LABELS: Record<string, string> = {
  CREAR: "Creación",
  MODIFICAR: "Modificación",
  ELIMINAR: "Eliminación",
  FUSIONAR: "Fusión",
};

const DETAIL_KEY_LABELS: Record<string, string> = {
  motivo: "Motivo",
  estado: "Estado",
  titulo: "Título",
  nombre: "Nombre",
  apellido: "Apellido",
  rol: "Rol",
  activo: "Activo",
  usuario: "Usuario",
  antes: "Antes",
  despues: "Después",
  destino: "Destino",
  origen: "Origen",
  entidad: "Entidad",
  accion: "Acción",
  cantidad: "Cantidad",
  archivosMovidos: "Archivos movidos",
  archivosDuplicados: "Archivos duplicados",
  materiasReasignadas: "Materias reasignadas",
  profesoresReasignados: "Profesores reasignados",
  cursosReasignados: "Cursos reasignados",
  documentoId: "Documento",
  usuarioId: "Usuario",
  anioLectivo: "Año lectivo",
  anioCursada: "Curso",
  division: "División",
};

type FiltersDraft = {
  entidad: string;
  usuarioId: string;
  desde: string;
  hasta: string;
};

type AppliedFilters = {
  entidad: string;
  usuarioId: string;
  desde: string;
  hasta: string;
};

const EMPTY_FILTERS: FiltersDraft = {
  entidad: "",
  usuarioId: "",
  desde: "",
  hasta: "",
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatEntity(value: string): string {
  return ENTITY_LABELS[value] ?? value;
}

function formatAction(value: string): string {
  return ACTION_LABELS[value] ?? value.replace(/_/g, " ").toLowerCase();
}

function humanizeKey(key: string): string {
  if (DETAIL_KEY_LABELS[key]) return DETAIL_KEY_LABELS[key];
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  if (!spaced) return key;
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isInternalKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return normalized === "id" || normalized.endsWith("id") || normalized.endsWith("ids");
}

function formatScalar(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (isUuid(trimmed)) return null;
    return trimmed;
  }
  return null;
}

function truncate(value: string, max = 120): { text: string; truncated: boolean } {
  if (value.length <= max) return { text: value, truncated: false };
  return { text: `${value.slice(0, max - 1).trimEnd()}…`, truncated: true };
}

type DetailEntry = { key: string; label: string; value: string; truncated: boolean };

function flattenDetail(
  value: unknown,
  prefix = "",
  depth = 0,
): DetailEntry[] {
  if (depth > 2 || value === null || value === undefined) return [];
  if (Array.isArray(value)) {
    const items = value
      .map((item) => {
        if (item && typeof item === "object" && !Array.isArray(item)) {
          const nested = flattenDetail(item, "", depth + 1);
          return nested.map((entry) => `${entry.label}: ${entry.value}`).join(", ");
        }
        return formatScalar(item);
      })
      .filter((item): item is string => Boolean(item));
    if (items.length === 0) return [];
    const joined = items.join(" · ");
    const t = truncate(joined);
    const label = prefix ? humanizeKey(prefix) : "Elementos";
    return [{ key: prefix || "items", label, value: t.text, truncated: t.truncated }];
  }
  if (typeof value === "object") {
    const entries: DetailEntry[] = [];
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      if (isInternalKey(key)) continue;
      if (inner && typeof inner === "object") {
        const nested = flattenDetail(inner, key, depth + 1);
        entries.push(...nested);
        continue;
      }
      const scalar = formatScalar(inner);
      if (!scalar) continue;
      const t = truncate(scalar);
      entries.push({ key, label: humanizeKey(key), value: t.text, truncated: t.truncated });
    }
    return entries;
  }
  const scalar = formatScalar(value);
  if (!scalar) return [];
  const t = truncate(scalar);
  const label = prefix ? humanizeKey(prefix) : "Detalle";
  return [{ key: prefix || "value", label, value: t.text, truncated: t.truncated }];
}

function Skeleton() {
  return (
    <div className="space-y-3" aria-label="Cargando" role="status">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-lg border border-slate-200 bg-white" />
      ))}
    </div>
  );
}

function ActionBadge({ action }: { action: string }) {
  const tone =
    action === "ELIMINAR"
      ? "bg-red-100 text-red-800"
      : action === "CREAR"
        ? "bg-emerald-100 text-emerald-800"
        : action === "FUSIONAR"
          ? "bg-amber-100 text-amber-800"
          : "bg-slate-100 text-slate-700";
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>
      {formatAction(action)}
    </span>
  );
}

function DetailCell({ detail }: { detail: Record<string, unknown> | null }) {
  const entries = useMemo(() => flattenDetail(detail), [detail]);
  if (entries.length === 0) {
    return <span className="text-slate-500">—</span>;
  }

  const visible = entries.slice(0, 3);
  const hidden = entries.slice(3);
  const hasMore = hidden.length > 0 || entries.some((entry) => entry.truncated);

  return (
    <div className="space-y-1">
      <dl className="space-y-1">
        {visible.map((entry, index) => (
          <div key={`${entry.key}-${index}`} className="flex flex-wrap gap-x-1 text-xs">
            <dt className="font-medium text-slate-600">{entry.label}:</dt>
            <dd className="text-slate-800 break-words">{entry.value}</dd>
          </div>
        ))}
      </dl>
      {hasMore ? (
        <details className="text-xs">
          <summary className="cursor-pointer select-none text-slate-600 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 rounded">
            Ver más detalle
          </summary>
          <dl className="mt-1 space-y-1">
            {hidden.map((entry, index) => (
              <div key={`${entry.key}-extra-${index}`} className="flex flex-wrap gap-x-1">
                <dt className="font-medium text-slate-600">{entry.label}:</dt>
                <dd className="text-slate-800 break-words">{entry.value}</dd>
              </div>
            ))}
          </dl>
          {entries.some((entry) => entry.truncated) && hidden.length === 0 ? (
            <p className="mt-1 text-slate-500">Algunos valores se muestran resumidos.</p>
          ) : null}
        </details>
      ) : null}
    </div>
  );
}

function toIsoStartOfDay(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

function toIsoEndOfDay(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(`${value}T23:59:59.999`);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

function AuditoriaContent() {
  const [draft, setDraft] = useState<FiltersDraft>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<AppliedFilters>(EMPTY_FILTERS);
  const [offset, setOffset] = useState(0);

  const [items, setItems] = useState<AuditoriaItem[]>([]);
  const [meta, setMeta] = useState<AuditoriaMeta>({ total: 0, limit: PAGE_SIZE, offset: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [users, setUsers] = useState<Usuario[]>([]);
  const [usersError, setUsersError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      setUsersError(null);
      const data = await listarUsuarios();
      setUsers(data);
    } catch (e) {
      setUsersError(errorMessage(e, "No se pudieron cargar los usuarios para el filtro."));
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadUsers();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadUsers]);

  const loadAudit = useCallback(async (filters: AppliedFilters, nextOffset: number) => {
    setLoading(true);
    setError(null);
    try {
      const result = await listarAuditoria({
        entidad: filters.entidad || undefined,
        usuarioId: filters.usuarioId || undefined,
        desde: toIsoStartOfDay(filters.desde),
        hasta: toIsoEndOfDay(filters.hasta),
        limit: PAGE_SIZE,
        offset: nextOffset,
      });
      setItems(result.data);
      setMeta(result.meta);
    } catch (e) {
      setError(errorMessage(e, "No se pudo cargar el historial de auditoría."));
      setItems([]);
      setMeta({ total: 0, limit: PAGE_SIZE, offset: nextOffset });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAudit(applied, offset);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [applied, offset, loadAudit]);

  const submitFilters = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setOffset(0);
    setApplied({ ...draft });
  };

  const clearFilters = () => {
    setDraft(EMPTY_FILTERS);
    setOffset(0);
    setApplied(EMPTY_FILTERS);
  };

  const total = meta.total;
  const from = total === 0 ? 0 : meta.offset + 1;
  const to = total === 0 ? 0 : Math.min(meta.offset + items.length, total);
  const canPrev = meta.offset > 0;
  const canNext = meta.offset + meta.limit < total;

  const selectedUserLabel = useMemo(() => {
    if (!applied.usuarioId) return null;
    const found = users.find((user) => user.id === applied.usuarioId);
    return found ? found.usuario : null;
  }, [applied.usuarioId, users]);

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <header>
          <h1 className="text-2xl font-semibold text-slate-900">Auditoría</h1>
          <p className="mt-1 text-sm text-slate-600">
            Revisá los movimientos realizados en el sistema.
          </p>
        </header>

        <form onSubmit={submitFilters} className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div>
              <label htmlFor="audit-entidad" className="block text-sm font-medium text-slate-700">Entidad</label>
              <select
                id="audit-entidad"
                value={draft.entidad}
                onChange={(e) => setDraft((s) => ({ ...s, entidad: e.target.value }))}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                {ENTITY_OPTIONS.map((option) => (
                  <option key={option.value || "all"} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="audit-usuario" className="block text-sm font-medium text-slate-700">Usuario</label>
              <select
                id="audit-usuario"
                value={draft.usuarioId}
                onChange={(e) => setDraft((s) => ({ ...s, usuarioId: e.target.value }))}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                <option value="">Todos los usuarios</option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>{user.usuario}</option>
                ))}
              </select>
              {usersError ? <p className="mt-1 text-xs text-red-700">{usersError}</p> : null}
            </div>

            <div>
              <label htmlFor="audit-desde" className="block text-sm font-medium text-slate-700">Desde</label>
              <input
                id="audit-desde"
                type="date"
                value={draft.desde}
                onChange={(e) => setDraft((s) => ({ ...s, desde: e.target.value }))}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>

            <div>
              <label htmlFor="audit-hasta" className="block text-sm font-medium text-slate-700">Hasta</label>
              <input
                id="audit-hasta"
                type="date"
                value={draft.hasta}
                onChange={(e) => setDraft((s) => ({ ...s, hasta: e.target.value }))}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="submit"
              className="inline-flex items-center justify-center rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400"
            >
              Filtrar
            </button>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
            >
              Limpiar filtros
            </button>
            <span className="text-sm text-slate-600" aria-live="polite">
              {from}-{to} de {total}
            </span>
            {selectedUserLabel && applied.usuarioId ? (
              <span className="text-xs text-slate-500">Usuario filtrado: {selectedUserLabel}</span>
            ) : null}
          </div>
        </form>

        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4" role="alert">
            <p className="text-sm font-medium text-red-800">No se pudo cargar la auditoría.</p>
            <p className="mt-1 text-sm text-red-700">{error}</p>
            <button
              type="button"
              onClick={() => void loadAudit(applied, offset)}
              className="mt-3 inline-flex items-center justify-center rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-400"
            >
              Reintentar
            </button>
          </div>
        ) : null}

        {loading ? <Skeleton /> : null}

        {!loading && !error && items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-base font-medium text-slate-900">No hay movimientos para los filtros elegidos.</p>
            <p className="mt-1 text-sm text-slate-600">Probá ampliar el rango de fechas o limpiar los filtros.</p>
          </div>
        ) : null}

        {!loading && !error && items.length > 0 ? (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200">
                <caption className="sr-only">Historial de auditoría</caption>
                <thead className="bg-slate-50">
                  <tr>
                    <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Fecha y hora</th>
                    <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Usuario</th>
                    <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Acción</th>
                    <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Entidad</th>
                    <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {items.map((item) => (
                    <tr key={item.id} className="align-top">
                      <td className="whitespace-nowrap px-3 py-3 text-sm text-slate-700">{formatDateTime(item.creadoAt)}</td>
                      <td className="px-3 py-3 text-sm text-slate-700">{item.usuario?.usuario ?? "Sistema"}</td>
                      <td className="px-3 py-3 text-sm text-slate-700"><ActionBadge action={item.accion} /></td>
                      <td className="px-3 py-3 text-sm text-slate-700">{formatEntity(item.entidad)}</td>
                      <td className="px-3 py-3 text-sm text-slate-700">
                        <DetailCell detail={item.detalle} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            Mostrando {from}-{to} de {total} movimientos.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canPrev || loading}
              onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
              className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Anterior
            </button>
            <button
              type="button"
              disabled={!canNext || loading}
              onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
              className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function AuditoriaPage() {
  return (
    <RoleGuard allowedRoles={["ADMIN"]}>
      <AuditoriaContent />
    </RoleGuard>
  );
}
