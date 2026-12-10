"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DocumentoPreview } from "../../components/documento-preview";
import { ApiError } from "../../services/api";
import {
  buscarDocumentos,
  type BuscarDocumentosParams,
  type BuscarDocumentosResult,
  type DocumentoCurso,
  type DocumentoResumen,
} from "../../services/documentos";

const PAGE_SIZE = 20;
const DEBOUNCE_MS = 300;

const TIPO_LABELS: Record<string, string> = {
  FOTOCOPIA: "Fotocopia",
  TRABAJO_PRACTICO: "Trabajo práctico",
  PROPUESTA: "Propuesta",
  CRONOGRAMA: "Cronograma",
  INSTITUCIONAL: "Institucional",
  OTRO: "Otro",
};

const CURSO_OPTIONS = [
  { value: "", label: "Todos" },
  { value: "1", label: "1°" },
  { value: "2", label: "2°" },
  { value: "3", label: "3°" },
  { value: "4", label: "4°" },
  { value: "5", label: "5°" },
  { value: "6", label: "6°" },
];

type SearchFilters = {
  anioLectivo: string;
  curso: string;
  division: string;
};

type SearchState = {
  q: string;
  filters: SearchFilters;
  offset: number;
  append: boolean;
};

function formatTipo(tipo: string): string {
  return TIPO_LABELS[tipo] ?? tipo;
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
  const trimmedApellido = apellido.trim();
  const trimmedNombre = nombre?.trim();
  if (trimmedNombre) return `${trimmedApellido}, ${trimmedNombre}`;
  return trimmedApellido;
}

function formatUpdatedAt(value: string): string {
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

function buildParams(state: SearchState): BuscarDocumentosParams {
  const params: BuscarDocumentosParams = {
    q: state.q.trim() || undefined,
    limit: PAGE_SIZE,
    offset: state.offset,
  };

  const anio = state.filters.anioLectivo.trim();
  if (anio) {
    const parsed = Number(anio);
    if (Number.isInteger(parsed)) params.anioLectivo = parsed;
  }
  if (state.filters.curso) params.curso = state.filters.curso;
  const division = state.filters.division.trim().toUpperCase();
  if (division) params.division = division;

  return params;
}

function getDivisionValidationMessage(filters: SearchFilters): string | null {
  if (filters.division.trim() && !filters.curso) {
    return "Elegí un curso para filtrar por división";
  }
  return null;
}

function hasActiveFilters(filters: SearchFilters): boolean {
  return Boolean(filters.anioLectivo.trim() || filters.curso || filters.division.trim());
}

function ResultsCount({
  total,
  loading,
}: {
  total: number | null;
  loading: boolean;
}) {
  let text = "";
  if (loading && total === null) text = "Buscando documentos...";
  else if (total !== null) text = total === 1 ? "1 resultado" : `${total} resultados`;

  return (
    <p className="text-sm text-slate-600" aria-live="polite" aria-atomic="true">
      {text}
    </p>
  );
}

function Badges({ items, format }: { items: string[]; format?: (value: string) => string }) {
  if (items.length === 0) return <span className="text-slate-500">-</span>;
  const visible = items.slice(0, 2);
  const remaining = items.length - visible.length;
  return (
    <div className="flex flex-wrap gap-1">
      {visible.map((item, index) => (
        <span
          key={`${item}-${index}`}
          className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
        >
          {format ? format(item) : item}
        </span>
      ))}
      {remaining > 0 ? (
        <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
          +{remaining}
        </span>
      ) : null}
    </div>
  );
}

function SkeletonRows() {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="hidden md:block">
        <table className="min-w-full divide-y divide-slate-200" aria-label="Cargando resultados">
          <thead className="bg-slate-50">
            <tr>
              {["Título", "Materias", "Cursos", "Profesores", "Escuela", "Tipo", "Actualizado"].map((col) => (
                <th key={col} scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {Array.from({ length: 5 }).map((_, rowIndex) => (
              <tr key={rowIndex}>
                {Array.from({ length: 7 }).map((__, cellIndex) => (
                  <td key={cellIndex} className="px-3 py-3">
                    <div className="h-4 animate-pulse rounded bg-slate-200" style={{ width: cellIndex === 0 ? "80%" : "60%" }} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="divide-y divide-slate-200 md:hidden">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="space-y-3 p-4">
            <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-slate-200" />
          </div>
        ))}
      </div>
    </div>
  );
}

function EmptyState({ query, hasFilters }: { query: string; hasFilters: boolean }) {
  const trimmed = query.trim();
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center">
      <p className="text-base font-medium text-slate-900">
        {trimmed ? `No hay resultados para “${trimmed}”` : "Todavía no hay documentos cargados."}
      </p>
      {trimmed || hasFilters ? (
        <p className="mt-2 text-sm text-slate-600">Probá con menos palabras.</p>
      ) : null}
    </div>
  );
}

function DocumentRow({
  doc,
  onOpen,
  isSelected,
}: {
  doc: DocumentoResumen;
  onOpen: (id: string) => void;
  isSelected?: boolean;
}) {
  const href = `/documentos?id=${encodeURIComponent(doc.id)}`;
  const materiaLabels = doc.materias.map((m) => m.nombre);
  const cursoLabels = doc.cursos.map((c) => formatCurso(c));
  const profesorLabels = doc.profesores.map((p) => formatProfesor(p.apellido, p.nombre));

  return (
    <tr
      tabIndex={0}
      role="link"
      aria-label={`Abrir documento ${doc.titulo}`}
      className={[
        "cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400",
        isSelected ? "bg-slate-100" : "hover:bg-slate-50 focus-visible:bg-slate-50",
      ].join(" ")}
      onClick={() => onOpen(doc.id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(doc.id);
        }
      }}
    >
      <td className="px-3 py-3 text-sm font-medium text-slate-900">
        <Link
          href={href}
          className="focus:outline-none"
          onClick={(event) => event.stopPropagation()}
        >
          {doc.titulo}
        </Link>
      </td>
      <td className="px-3 py-3 text-sm text-slate-700">
        <Badges items={materiaLabels} />
      </td>
      <td className="px-3 py-3 text-sm text-slate-700">
        <Badges items={cursoLabels} />
      </td>
      <td className="px-3 py-3 text-sm text-slate-700">
        <Badges items={profesorLabels} />
      </td>
      <td className="px-3 py-3 text-sm text-slate-700">{doc.escuela.sigla || doc.escuela.nombre}</td>
      <td className="px-3 py-3 text-sm text-slate-700">{formatTipo(doc.tipo)}</td>
      <td className="whitespace-nowrap px-3 py-3 text-sm text-slate-700">{formatUpdatedAt(doc.updatedAt)}</td>
    </tr>
  );
}

function DocumentCard({
  doc,
  onOpen,
}: {
  doc: DocumentoResumen;
  onOpen: (id: string) => void;
}) {
  const href = `/documentos?id=${encodeURIComponent(doc.id)}`;
  const materiaLabels = doc.materias.map((m) => m.nombre);
  const cursoLabels = doc.cursos.map((c) => formatCurso(c));
  const profesorLabels = doc.profesores.map((p) => formatProfesor(p.apellido, p.nombre));

  return (
    <article
      tabIndex={0}
      role="link"
      aria-label={`Abrir documento ${doc.titulo}`}
      className="cursor-pointer rounded-lg border border-slate-200 bg-white p-4 shadow-sm hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
      onClick={() => onOpen(doc.id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(doc.id);
        }
      }}
    >
      <Link
        href={href}
        className="block text-base font-semibold text-slate-900 focus:outline-none"
        onClick={(event) => event.stopPropagation()}
      >
        {doc.titulo}
      </Link>
      <dl className="mt-3 space-y-2 text-sm">
        <div>
          <dt className="font-medium text-slate-600">Materias</dt>
          <dd className="mt-1 text-slate-800">
            <Badges items={materiaLabels} />
          </dd>
        </div>
        <div>
          <dt className="font-medium text-slate-600">Cursos</dt>
          <dd className="mt-1 text-slate-800">
            <Badges items={cursoLabels} />
          </dd>
        </div>
        <div>
          <dt className="font-medium text-slate-600">Profesores</dt>
          <dd className="mt-1 text-slate-800">
            <Badges items={profesorLabels} />
          </dd>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-700">
          <div>
            <dt className="inline font-medium text-slate-600">Escuela: </dt>
            <dd className="inline">{doc.escuela.sigla || doc.escuela.nombre}</dd>
          </div>
          <div>
            <dt className="inline font-medium text-slate-600">Tipo: </dt>
            <dd className="inline">{formatTipo(doc.tipo)}</dd>
          </div>
        </div>
        <div className="text-slate-700">
          <dt className="inline font-medium text-slate-600">Actualizado: </dt>
          <dd className="inline">{formatUpdatedAt(doc.updatedAt)}</dd>
        </div>
      </dl>
    </article>
  );
}

function ResultsList({
  documents,
  onOpen,
  selectedId,
}: {
  documents: DocumentoResumen[];
  onOpen: (id: string) => void;
  selectedId?: string | null;
}) {
  return (
    <div className="space-y-3">
      <div className="hidden overflow-hidden rounded-lg border border-slate-200 bg-white md:block">
        <table className="min-w-full divide-y divide-slate-200">
          <caption className="sr-only">Resultados de búsqueda de documentos</caption>
          <thead className="bg-slate-50">
            <tr>
              <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Título</th>
              <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Materias</th>
              <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Cursos</th>
              <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Profesores</th>
              <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Escuela</th>
              <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Tipo</th>
              <th scope="col" className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">Actualizado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {documents.map((doc) => (
              <DocumentRow key={doc.id} doc={doc} onOpen={onOpen} isSelected={doc.id === selectedId} />
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-3 md:hidden">
        {documents.map((doc) => (
          <DocumentCard key={doc.id} doc={doc} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

export default function BuscarPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<SearchFilters>({ anioLectivo: "", curso: "", division: "" });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [documents, setDocuments] = useState<DocumentoResumen[]>([]);
  const [meta, setMeta] = useState<BuscarDocumentosResult["meta"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeQuery, setActiveQuery] = useState("");
  const [selectedPreviewId, setSelectedPreviewId] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<number | null>(null);
  const lastRequestRef = useRef<SearchState | null>(null);

  const divisionError = getDivisionValidationMessage(filters);

  const selectedPreviewDoc = useMemo(
    () => documents.find((doc) => doc.id === selectedPreviewId) ?? null,
    [documents, selectedPreviewId],
  );

  const runSearch = useCallback(async (state: SearchState) => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    const validationError = getDivisionValidationMessage(state.filters);
    if (validationError) {
      abortRef.current?.abort();
      requestIdRef.current += 1;
      setErrorMessage(null);
      setDocuments([]);
      setMeta(null);
      setLoading(false);
      setLoadingMore(false);
      setSelectedPreviewId(null);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const requestId = ++requestIdRef.current;
    lastRequestRef.current = state;

    if (state.append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }
    setErrorMessage(null);

    try {
      const result = await buscarDocumentos(buildParams(state), controller.signal);
      if (requestId !== requestIdRef.current) return;

      setDocuments((prev) => (state.append ? [...prev, ...result.data] : result.data));
      setMeta(result.meta);
      setActiveQuery(state.q.trim());
      if (!state.append) {
        setSelectedPreviewId((prev) => (prev && result.data.some((doc) => doc.id === prev) ? prev : null));
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (requestId !== requestIdRef.current) return;

      const message =
        error instanceof ApiError ? error.message : "Ocurrió un error. Intentá de nuevo.";
      setErrorMessage(message);
      if (!state.append) {
        setDocuments([]);
        setMeta(null);
        setSelectedPreviewId(null);
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runSearch({ q: "", filters: { anioLectivo: "", curso: "", division: "" }, offset: 0, append: false });
    }, 0);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, [runSearch]);

  const triggerSearch = useCallback(
    (nextQuery: string, nextFilters: SearchFilters, immediate: boolean) => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }

      const nextState: SearchState = { q: nextQuery, filters: nextFilters, offset: 0, append: false };
      if (immediate) {
        void runSearch(nextState);
        return;
      }

      debounceRef.current = window.setTimeout(() => {
        void runSearch(nextState);
      }, DEBOUNCE_MS);
    },
    [runSearch],
  );

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setSelectedPreviewId(null);
    triggerSearch(value, filters, false);
  };

  const handleQueryKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      triggerSearch(query, filters, true);
    }
  };

  const updateFilters = (patch: Partial<SearchFilters>) => {
    const nextFilters: SearchFilters = { ...filters, ...patch };
    if (patch.curso === "" && !("division" in patch)) {
      // Keep division value visible but validation will block the request.
    }
    setFilters(nextFilters);
    setSelectedPreviewId(null);
    triggerSearch(query, nextFilters, true);
  };

  const handleRetry = () => {
    const last = lastRequestRef.current ?? { q: query, filters, offset: 0, append: false };
    void runSearch(last);
  };

  const handleLoadMore = () => {
    if (!meta || loading || loadingMore) return;
    const nextOffset = meta.offset + meta.limit;
    if (nextOffset >= meta.total) return;
    void runSearch({ q: query, filters, offset: nextOffset, append: true });
  };

  const handleDocumentActivate = (id: string) => {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      setSelectedPreviewId(id);
    } else {
      router.push(`/documentos?id=${encodeURIComponent(id)}`);
    }
  };

  const handleClosePreview = () => {
    setSelectedPreviewId(null);
  };

  const showEmpty = !loading && !errorMessage && documents.length === 0 && !divisionError;
  const canLoadMore = Boolean(meta && !loading && !loadingMore && meta.offset + meta.limit < meta.total);

  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900">Buscar fotocopias</h1>
        </header>

        <section aria-label="Búsqueda de documentos" className="space-y-4">
          <div>
            <label htmlFor="buscar-documentos" className="sr-only">
              Buscar documentos
            </label>
            <input
              id="buscar-documentos"
              name="q"
              type="search"
              autoFocus
              value={query}
              onChange={(event) => handleQueryChange(event.target.value)}
              onKeyDown={handleQueryKeyDown}
              placeholder="Buscar por materia, profesor, año, escuela o título"
              autoComplete="off"
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
            />
            <p className="mt-2 text-sm text-slate-600">
              Escribí materia, profesor, año, escuela o parte del título. Ej.: <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-800">mat 2026</code>
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white">
            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-controls="filtros-busqueda"
              onClick={() => setFiltersOpen((open) => !open)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400"
            >
              <span>Filtros</span>
              <span aria-hidden="true" className="text-slate-500">{filtersOpen ? "−" : "+"}</span>
            </button>

            {filtersOpen ? (
              <div id="filtros-busqueda" className="border-t border-slate-200 px-4 py-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label htmlFor="filtro-anio" className="block text-sm font-medium text-slate-700">
                      Año lectivo
                    </label>
                    <input
                      id="filtro-anio"
                      name="anioLectivo"
                      type="number"
                      inputMode="numeric"
                      min={2000}
                      max={2100}
                      value={filters.anioLectivo}
                      onChange={(event) => updateFilters({ anioLectivo: event.target.value })}
                      placeholder="Ej.: 2026"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                    />
                  </div>

                  <div>
                    <label htmlFor="filtro-curso" className="block text-sm font-medium text-slate-700">
                      Curso
                    </label>
                    <select
                      id="filtro-curso"
                      name="curso"
                      value={filters.curso}
                      onChange={(event) => updateFilters({ curso: event.target.value })}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                    >
                      {CURSO_OPTIONS.map((option) => (
                        <option key={option.value || "todos"} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="filtro-division" className="block text-sm font-medium text-slate-700">
                      División
                    </label>
                    <input
                      id="filtro-division"
                      name="division"
                      type="text"
                      maxLength={10}
                      value={filters.division}
                      onChange={(event) => updateFilters({ division: event.target.value.toUpperCase() })}
                      placeholder="Ej.: A"
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 uppercase placeholder:normal-case focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                    />
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-500">
                  Si elegís división, también aparecen los documentos que aplican a todas las divisiones del curso.
                </p>

                {divisionError ? (
                  <p className="mt-2 text-sm text-amber-700" role="status">
                    {divisionError}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-3">
            <ResultsCount total={meta?.total ?? null} loading={loading} />
          </div>

          {errorMessage ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4" role="alert">
              <p className="text-sm font-medium text-red-800">No se pudieron cargar los resultados.</p>
              <p className="mt-1 text-sm text-red-700">{errorMessage}</p>
              <button
                type="button"
                onClick={handleRetry}
                className="mt-3 inline-flex items-center justify-center rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-400"
              >
                Reintentar
              </button>
            </div>
          ) : null}

          {loading && !loadingMore ? <SkeletonRows /> : null}

          {!loading && !errorMessage && documents.length > 0 ? (
            <div className={selectedPreviewDoc ? "flex flex-col gap-4 lg:flex-row lg:items-start" : undefined}>
              <div className={selectedPreviewDoc ? "min-w-0 flex-1" : undefined}>
                <ResultsList documents={documents} onOpen={handleDocumentActivate} selectedId={selectedPreviewId} />
              </div>
              {selectedPreviewDoc ? (
                <DocumentoPreview
                  key={selectedPreviewDoc.id}
                  documentoId={selectedPreviewDoc.id}
                  titulo={selectedPreviewDoc.titulo}
                  estado={selectedPreviewDoc.estado}
                  fichaHref={`/documentos?id=${encodeURIComponent(selectedPreviewDoc.id)}`}
                  onClose={handleClosePreview}
                  className="hidden lg:block lg:w-[40%] lg:shrink-0 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto"
                />
              ) : null}
            </div>
          ) : null}

          {loadingMore ? (
            <p className="text-sm text-slate-600" role="status" aria-live="polite">
              Cargando más resultados...
            </p>
          ) : null}

          {showEmpty ? <EmptyState query={activeQuery} hasFilters={hasActiveFilters(filters)} /> : null}

          {canLoadMore ? (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loadingMore ? "Cargando..." : "Mostrar más"}
              </button>
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
