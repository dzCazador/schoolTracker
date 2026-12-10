"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { RoleGuard } from "../../components/role-guard";
import { ApiError } from "../../services/api";
import {
  listarEscuelas,
  listarMaterias,
  listarProfesores,
  type Escuela,
  type Materia,
  type Profesor,
} from "../../services/catalogos";
import {
  confirmarDocumento,
  crearBorradorDocumento,
  type BorradorArchivoRespuesta,
  type CrearBorradorInput,
  type DocumentoTipo,
} from "../../services/documentos";

const MAX_FILES = 10;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_KEYWORDS = 15;
const MIN_KEYWORD_LENGTH = 2;
const MAX_KEYWORD_LENGTH = 60;

const ACCEPTED_EXTENSIONS = [".pdf", ".docx", ".jpg", ".jpeg", ".png"] as const;
const ACCEPTED_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
]);

const TIPO_OPTIONS: Array<{ value: DocumentoTipo; label: string }> = [
  { value: "FOTOCOPIA", label: "Fotocopia" },
  { value: "TRABAJO_PRACTICO", label: "Trabajo práctico" },
  { value: "PROPUESTA", label: "Propuesta" },
  { value: "CRONOGRAMA", label: "Cronograma" },
  { value: "INSTITUCIONAL", label: "Institucional" },
  { value: "OTRO", label: "Otro" },
];

const CURSO_OPTIONS = [
  { value: "", label: "Todos los cursos" },
  { value: "1", label: "1°" },
  { value: "2", label: "2°" },
  { value: "3", label: "3°" },
  { value: "4", label: "4°" },
  { value: "5", label: "5°" },
  { value: "6", label: "6°" },
];

const TITLE_STOPWORDS = new Set([
  "para", "profe", "profesor", "profesora", "trabajo", "semana", "cuadernillo", "propuesta", "instancia",
  "cierre", "lectivo", "fotocopia", "documento", "ano", "anos", "grado", "division", "turno", "manana",
  "tarde", "noche", "cpem", "epet", "epea", "jardin", "del", "las", "los", "con", "por", "una", "uno",
  "unes", "unos", "unas", "curso", "ciclo", "basico", "orientado", "taller", "clase", "actividades",
  "actividad", "material", "teorico", "teoria", "practico", "evaluacion", "final",
]);

const COURSE_TOKEN_RE = /^(?:[1-6](?:ro|do|to|vo|mo|ero|ndo|rto)?|primero|segundo|tercero|cuarto|quinto|sexto)$/i;

type UploadStatus = "pendiente" | "subiendo" | "listo" | "error";

type SelectedFile = {
  id: string;
  file: File;
  sha256: string;
  status: UploadStatus;
  error?: string;
};

type CourseRow = {
  id: string;
  anioLectivo: string;
  anioCursada: string;
  division: string;
};

function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function normalizeKeywordKey(value: string): string {
  return value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
}

function getFileExtension(name: string): string {
  const index = name.lastIndexOf(".");
  return index < 0 ? "" : name.slice(index).toLowerCase();
}

function isAllowedFile(file: File): string | null {
  const ext = getFileExtension(file.name);
  if (!ACCEPTED_EXTENSIONS.includes(ext as (typeof ACCEPTED_EXTENSIONS)[number])) {
    return `Formato no permitido (${ext || "sin extensión"}). Usá PDF, DOCX, JPG o PNG.`;
  }
  if (file.size <= 0) return "El archivo está vacío.";
  if (file.size > MAX_FILE_BYTES) return `Supera el máximo de ${formatBytes(MAX_FILE_BYTES)}.`;
  if (file.type && !ACCEPTED_MIME_TYPES.has(file.type)) {
    const extMimeOk = [".pdf", ".docx", ".jpg", ".jpeg", ".png"].includes(ext);
    if (!extMimeOk) return "Tipo de archivo no permitido.";
  }
  return null;
}

function inferMimeType(file: File): string {
  if (file.type && ACCEPTED_MIME_TYPES.has(file.type)) return file.type;
  switch (getFileExtension(file.name)) {
    case ".pdf": return "application/pdf";
    case ".docx": return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case ".jpg":
    case ".jpeg": return "image/jpeg";
    case ".png": return "image/png";
    default: return file.type || "application/octet-stream";
  }
}

async function computeSha256Hex(file: File): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle?.digest) {
    throw new Error("No se pudo calcular el hash del archivo en este navegador.");
  }
  const buffer = await file.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function suggestKeywordsFromTitle(title: string): string[] {
  const normalized = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const tokens = normalized
    .split(/[^a-z0-9ñ]+/i)
    .map((t) => t.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const suggestions: string[] = [];
  for (const token of tokens) {
    if (token.length < 4) continue;
    if (/^\d+$/.test(token)) continue;
    if (COURSE_TOKEN_RE.test(token)) continue;
    if (TITLE_STOPWORDS.has(token)) continue;
    const key = normalizeKeywordKey(token);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    suggestions.push(token);
    if (suggestions.length >= 12) break;
  }
  return suggestions;
}

const PDF_TEXT_STOPWORDS = new Set([
  ...TITLE_STOPWORDS,
  "pagina", "paginas", "ejercicio", "ejercicios", "actividad", "actividades",
  "nombre", "apellido", "fecha", "curso", "colegio", "escuela", "alumno",
  "alumna", "profesor", "profesora", "evaluacion", "tema", "temas",
  "objetivo", "objetivos", "consigna", "consignas", "responder", "completar",
  "leer", "siguiente", "siguientes", "texto", "punto", "puntos",
]);

function extractKeywordCandidatesFromText(text: string, limit = 10): string[] {
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const tokens = normalized
    .split(/[^a-z0-9ñ]+/i)
    .map((t) => t.trim())
    .filter(Boolean);
  const counts = new Map<string, number>();
  for (const token of tokens) {
    if (token.length < 4) continue;
    if (/^\d+$/.test(token)) continue;
    if (COURSE_TOKEN_RE.test(token)) continue;
    if (PDF_TEXT_STOPWORDS.has(token)) continue;
    const key = normalizeKeywordKey(token);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([token]) => token);
}

async function extractPdfKeywordSuggestions(file: File): Promise<string[]> {
  if (getFileExtension(file.name) !== ".pdf") return [];
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
    const data = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data, useSystemFonts: true });
    const pdf = await loadingTask.promise;
    try {
      const page = await pdf.getPage(1);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? String(item.str) : ""))
        .join(" ");
      if (text.replace(/\s+/g, "").length < 50) return [];
      return extractKeywordCandidatesFromText(text, 10);
    } finally {
      await pdf.destroy();
    }
  } catch {
    // Scanned/image-only PDF or extraction failure: no OCR, no suggestions.
    return [];
  }
}

function buildUploadHeaders(file: File, token: string | undefined): HeadersInit {
  const headers: Record<string, string> = { "content-type": inferMimeType(file) };
  if (token) headers["x-upsert"] = "false";
  return headers;
}

function withToken(url: string, token: string): string {
  if (url.includes("token=")) return url;
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}token=${encodeURIComponent(token)}`;
}

async function safeResponseText(response: Response): Promise<string> {
  try {
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const data = (await response.json()) as { message?: string | string[]; error?: string };
      if (typeof data?.message === "string") return data.message;
      if (Array.isArray(data?.message)) return data.message.filter((m) => typeof m === "string").join(". ");
      if (typeof data?.error === "string") return data.error;
    }
    return (await response.text()).slice(0, 200);
  } catch {
    return "";
  }
}

async function uploadFileToSignedUrl(file: File, target: BorradorArchivoRespuesta): Promise<void> {
  const headers = buildUploadHeaders(file, target.token);
  const first = await fetch(target.uploadUrl, { method: "PUT", headers, body: file });
  if (first.ok) return;

  const shouldRetryWithToken =
    target.token &&
    !target.uploadUrl.includes("token=") &&
    (first.status === 400 || first.status === 401 || first.status === 403);

  if (shouldRetryWithToken) {
    const retry = await fetch(withToken(target.uploadUrl, target.token as string), { method: "PUT", headers, body: file });
    if (retry.ok) return;
    const text = await safeResponseText(retry);
    throw new Error(text || `No se pudo subir el archivo (código ${retry.status}).`);
  }

  const text = await safeResponseText(first);
  throw new Error(text || `No se pudo subir el archivo (código ${first.status}).`);
}

function makeDefaultCourse(): CourseRow {
  return { id: uid(), anioLectivo: String(new Date().getFullYear()), anioCursada: "", division: "" };
}

function labelProfesor(profesor: Profesor): string {
  const nombre = profesor.nombre?.trim();
  return nombre ? `${profesor.apellido}, ${nombre}` : profesor.apellido;
}


function CargarPageContent() {
  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [escuelaId, setEscuelaId] = useState("");
  const [tipo, setTipo] = useState<DocumentoTipo>("FOTOCOPIA");
  const [materiaIds, setMateriaIds] = useState<string[]>([]);
  const [profesorIds, setProfesorIds] = useState<string[]>([]);
  const [courses, setCourses] = useState<CourseRow[]>([makeDefaultCourse()]);
  const [keywords, setKeywords] = useState<string[]>([]);
  const [keywordInput, setKeywordInput] = useState("");
  const [pdfExtraction, setPdfExtraction] = useState<{ fileName: string; keywords: string[] }>({
    fileName: "",
    keywords: [],
  });
  const [declaracionCatedra, setDeclaracionCatedra] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<SelectedFile[]>([]);

  const [escuelas, setEscuelas] = useState<Escuela[]>([]);
  const [materias, setMaterias] = useState<Materia[]>([]);
  const [profesores, setProfesores] = useState<Profesor[]>([]);
  const [catalogsLoading, setCatalogsLoading] = useState(true);
  const [catalogsError, setCatalogsError] = useState<string | null>(null);

  const [materiaQuery, setMateriaQuery] = useState("");
  const [profesorQuery, setProfesorQuery] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [documentoId, setDocumentoId] = useState<string | null>(null);
  const [borradorArchivos, setBorradorArchivos] = useState<BorradorArchivoRespuesta[]>([]);
  const [successDocumentoId, setSuccessDocumentoId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      setCatalogsLoading(true);
      setCatalogsError(null);
      try {
        const [escuelasData, materiasData, profesoresData] = await Promise.all([
          listarEscuelas(),
          listarMaterias(),
          listarProfesores(),
        ]);
        if (!active) return;
        setEscuelas(escuelasData);
        setMaterias(materiasData);
        setProfesores(profesoresData);
      } catch (error) {
        if (!active) return;
        setCatalogsError(error instanceof ApiError ? error.message : "No se pudieron cargar los catálogos.");
      } finally {
        if (active) setCatalogsLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const firstPdf = selectedFiles.find((item) => getFileExtension(item.file.name) === ".pdf")?.file ?? null;
  const firstPdfName = firstPdf?.name ?? null;

  useEffect(() => {
    if (!firstPdf || !firstPdfName) return;

    let active = true;
    void (async () => {
      const extracted = await extractPdfKeywordSuggestions(firstPdf);
      if (!active) return;
      setPdfExtraction({ fileName: firstPdfName, keywords: extracted });
    })();

    return () => {
      active = false;
    };
  }, [firstPdf, firstPdfName]);

  const effectivePdfSuggestions = useMemo(
    () => (firstPdfName && pdfExtraction.fileName === firstPdfName ? pdfExtraction.keywords : []),
    [firstPdfName, pdfExtraction],
  );
  const effectivePdfSuggestionsLoading = Boolean(firstPdfName) && pdfExtraction.fileName !== firstPdfName;

  const suggestedKeywords = useMemo(() => {
    const existing = new Set(keywords.map(normalizeKeywordKey));
    const merged: string[] = [];
    const seen = new Set<string>();

    for (const source of [suggestKeywordsFromTitle(titulo), effectivePdfSuggestions]) {
      for (const token of source) {
        const key = normalizeKeywordKey(token);
        if (!key || existing.has(key) || seen.has(key)) continue;
        seen.add(key);
        merged.push(token);
        if (merged.length >= 12) return merged;
      }
    }

    return merged;
  }, [titulo, keywords, effectivePdfSuggestions]);

  const filteredMaterias = useMemo(() => {
    const q = materiaQuery.trim().toLowerCase();
    return q ? materias.filter((m) => m.nombre.toLowerCase().includes(q)) : materias;
  }, [materias, materiaQuery]);

  const filteredProfesores = useMemo(() => {
    const q = profesorQuery.trim().toLowerCase();
    return q ? profesores.filter((p) => labelProfesor(p).toLowerCase().includes(q)) : profesores;
  }, [profesores, profesorQuery]);

  function resetForm() {
    setTitulo(""); setDescripcion(""); setEscuelaId(""); setTipo("FOTOCOPIA");
    setMateriaIds([]); setProfesorIds([]); setCourses([makeDefaultCourse()]);
    setKeywords([]); setKeywordInput(""); setPdfExtraction({ fileName: "", keywords: [] }); setDeclaracionCatedra(false);
    setSelectedFiles([]); setSubmitError(null); setDocumentoId(null);
    setBorradorArchivos([]); setSuccessDocumentoId(null); setMateriaQuery(""); setProfesorQuery("");
  }

  function addKeyword(raw: string) {
    const value = raw.trim().replace(/\s+/g, " ");
    if (!value) return;
    if (value.length < MIN_KEYWORD_LENGTH || value.length > MAX_KEYWORD_LENGTH) {
      setSubmitError(`Cada palabra clave debe tener entre ${MIN_KEYWORD_LENGTH} y ${MAX_KEYWORD_LENGTH} caracteres.`);
      return;
    }
    const key = normalizeKeywordKey(value);
    if (keywords.some((k) => normalizeKeywordKey(k) === key)) { setKeywordInput(""); return; }
    if (keywords.length >= MAX_KEYWORDS) { setSubmitError(`Podés cargar hasta ${MAX_KEYWORDS} palabras clave.`); return; }
    setSubmitError(null);
    setKeywords((prev) => [...prev, value]);
    setKeywordInput("");
  }

  function removeKeyword(value: string) { setKeywords((prev) => prev.filter((k) => k !== value)); }
  function handleKeywordKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") { event.preventDefault(); addKeyword(keywordInput); }
  }
  function toggleMateria(id: string) { setMateriaIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])); }
  function toggleProfesor(id: string) { setProfesorIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])); }
  function updateCourse(id: string, patch: Partial<CourseRow>) { setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c))); }
  function addCourse() { setCourses((prev) => [...prev, makeDefaultCourse()]); }
  function removeCourse(id: string) { setCourses((prev) => (prev.length <= 1 ? prev : prev.filter((c) => c.id !== id))); }

  async function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    const availableSlots = MAX_FILES - selectedFiles.length;
    if (availableSlots <= 0) { setSubmitError(`Podés adjuntar hasta ${MAX_FILES} archivos.`); return; }
    const toAdd = incoming.slice(0, availableSlots);
    if (incoming.length > availableSlots) setSubmitError(`Solo se agregaron ${availableSlots} archivo(s). El máximo es ${MAX_FILES}.`);
    else setSubmitError(null);

    const prepared: SelectedFile[] = [];
    for (const file of toAdd) {
      const validationError = isAllowedFile(file);
      if (validationError) { setSubmitError(`${file.name}: ${validationError}`); continue; }
      try {
        const hash = await computeSha256Hex(file);
        prepared.push({ id: uid(), file, sha256: hash, status: "pendiente" });
      } catch (error) {
        setSubmitError(`${file.name}: ${error instanceof Error ? error.message : "No se pudo preparar el archivo."}`);
      }
    }
    if (prepared.length > 0) setSelectedFiles((prev) => [...prev, ...prepared]);
  }

  function removeFile(id: string) { setSelectedFiles((prev) => prev.filter((f) => f.id !== id)); }

  function validateForm(): string | null {
    const trimmedTitle = titulo.trim();
    if (trimmedTitle.length < 3 || trimmedTitle.length > 200) return "El título debe tener entre 3 y 200 caracteres.";
    if (!escuelaId) return "Seleccioná una escuela.";
    if (materiaIds.length < 1) return "Seleccioná al menos una materia.";
    if (courses.length < 1) return "Agregá al menos un curso.";
    for (const course of courses) {
      const year = Number(course.anioLectivo);
      if (!Number.isInteger(year) || year < 2000 || year > 2100) return "El año lectivo debe ser un número entre 2000 y 2100.";
      if (course.division.trim() && !course.anioCursada) return "La división requiere indicar el año de cursada.";
    }
    if (selectedFiles.length < 1) return "Adjuntá al menos un archivo.";
    if (selectedFiles.length > MAX_FILES) return `Podés adjuntar hasta ${MAX_FILES} archivos.`;
    for (const item of selectedFiles) {
      const err = isAllowedFile(item.file);
      if (err) return `${item.file.name}: ${err}`;
      if (!item.sha256 || item.sha256.length !== 64) return `No se pudo calcular el hash de ${item.file.name}.`;
    }
    if (!declaracionCatedra) return "Debés confirmar que el material es de cátedra y no contiene datos personales.";
    if (keywords.length > MAX_KEYWORDS) return `Podés cargar hasta ${MAX_KEYWORDS} palabras clave.`;
    for (const keyword of keywords) {
      if (keyword.trim().length < MIN_KEYWORD_LENGTH || keyword.trim().length > MAX_KEYWORD_LENGTH) {
        return `Cada palabra clave debe tener entre ${MIN_KEYWORD_LENGTH} y ${MAX_KEYWORD_LENGTH} caracteres.`;
      }
    }
    return null;
  }

  function buildPayload(): CrearBorradorInput {
    const trimmedDescription = descripcion.trim();
    const payload: CrearBorradorInput = {
      titulo: titulo.trim(),
      escuelaId,
      tipo,
      materiaIds,
      cursos: courses.map((course) => {
        const row: { anioLectivo: number; anioCursada?: string; division?: string } = { anioLectivo: Number(course.anioLectivo) };
        const anioCursada = course.anioCursada.trim();
        const division = course.division.trim().toUpperCase();
        if (anioCursada) row.anioCursada = anioCursada;
        if (division) row.division = division;
        return row;
      }),
      declaracionCatedra: true,
      archivos: selectedFiles.map((item) => ({
        nombre: item.file.name,
        tamanioBytes: item.file.size,
        mimeType: inferMimeType(item.file),
        sha256: item.sha256,
      })),
    };
    if (trimmedDescription) payload.descripcion = trimmedDescription;
    if (profesorIds.length > 0) payload.profesorIds = profesorIds;
    if (keywords.length > 0) payload.palabrasClave = keywords.map((k) => k.trim()).filter(Boolean);
    return payload;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    const validationError = validateForm();
    if (validationError) { setSubmitError(validationError); return; }

    setSubmitting(true);
    try {
      let currentDocumentoId = documentoId;
      let currentTargets = borradorArchivos;
      let createdNewBorrador = false;

      if (!currentDocumentoId || currentTargets.length !== selectedFiles.length) {
        const borrador = await crearBorradorDocumento(buildPayload());
        currentDocumentoId = borrador.documentoId;
        currentTargets = borrador.archivos ?? [];
        createdNewBorrador = true;
        setDocumentoId(currentDocumentoId);
        setBorradorArchivos(currentTargets);
        setSelectedFiles((prev) => prev.map((f) => ({ ...f, status: "pendiente", error: undefined })));
      }

      if (currentTargets.length !== selectedFiles.length) {
        throw new Error("La respuesta del servidor no coincide con los archivos seleccionados. Revisá e intentá de nuevo.");
      }

      const baseFiles = selectedFiles.map((f) => ({ ...f }));
      const normalizedSnapshot = createdNewBorrador ? baseFiles.map((f) => ({ ...f, status: "pendiente" as const, error: undefined })) : baseFiles;
      const pendingOrError = normalizedSnapshot.filter((f) => f.status !== "listo");
      const targetsToUpload: BorradorArchivoRespuesta[] = [];
      const filesToUpload: SelectedFile[] = [];
      normalizedSnapshot.forEach((file, index) => {
        if (file.status === "listo") return;
        const target = currentTargets[index];
        if (target) { targetsToUpload.push(target); filesToUpload.push(file); }
      });
      if (filesToUpload.length !== pendingOrError.length) {
        throw new Error("Faltan URLs de subida para algunos archivos. Revisá e intentá de nuevo.");
      }

      let uploadOk = true;
      await Promise.all(filesToUpload.map(async (item, idx) => {
        const target = targetsToUpload[idx];
        setSelectedFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, status: "subiendo", error: undefined } : f)));
        try {
          await uploadFileToSignedUrl(item.file, target);
          setSelectedFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, status: "listo", error: undefined } : f)));
        } catch (error) {
          uploadOk = false;
          const message = error instanceof Error ? error.message : "No se pudo subir el archivo.";
          setSelectedFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, status: "error", error: message } : f)));
        }
      }));

      if (!uploadOk) {
        setSubmitError("Algunos archivos no se pudieron subir. Podés reintentar la subida de los archivos con error.");
        return;
      }

      await confirmarDocumento(currentDocumentoId);
      setSuccessDocumentoId(currentDocumentoId);
      toast.success("Documento cargado");
    } catch (error) {
      setSubmitError(error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Ocurrió un error al cargar el documento.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetryUploads() {
    if (!documentoId || borradorArchivos.length !== selectedFiles.length) {
      setSubmitError("No hay una carga pendiente para reintentar. Volvé a enviar el formulario.");
      return;
    }
    setSubmitError(null);
    setSubmitting(true);
    try {
      const failed = selectedFiles.map((file, index) => ({ file, index })).filter((entry) => entry.file.status === "error");
      if (failed.length === 0) {
        await confirmarDocumento(documentoId);
        setSuccessDocumentoId(documentoId);
        toast.success("Documento cargado");
        return;
      }

      let uploadOk = true;
      await Promise.all(failed.map(async ({ file, index }) => {
        const target = borradorArchivos[index];
        if (!target) {
          uploadOk = false;
          setSelectedFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, status: "error", error: "Falta la URL de subida." } : f)));
          return;
        }
        setSelectedFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, status: "subiendo", error: undefined } : f)));
        try {
          await uploadFileToSignedUrl(file.file, target);
          setSelectedFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, status: "listo", error: undefined } : f)));
        } catch (error) {
          uploadOk = false;
          const message = error instanceof Error ? error.message : "No se pudo subir el archivo.";
          setSelectedFiles((prev) => prev.map((f) => (f.id === file.id ? { ...f, status: "error", error: message } : f)));
        }
      }));

      if (!uploadOk) {
        setSubmitError("Algunos archivos no se pudieron subir. Podés reintentar la subida de los archivos con error.");
        return;
      }
      await confirmarDocumento(documentoId);
      setSuccessDocumentoId(documentoId);
      toast.success("Documento cargado");
    } catch (error) {
      setSubmitError(error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Ocurrió un error al confirmar la carga.");
    } finally {
      setSubmitting(false);
    }
  }

  const hasFailedUploads = selectedFiles.some((f) => f.status === "error");
  const canRetry = Boolean(documentoId) && hasFailedUploads && !submitting;
  const allUploaded = selectedFiles.length > 0 && selectedFiles.every((f) => f.status === "listo");
  const canConfirmOnly = Boolean(documentoId) && allUploaded && !successDocumentoId && !submitting;

  if (successDocumentoId) {
    return (
      <main className="p-4 md:p-6">
        <div className="mx-auto max-w-3xl rounded-lg border border-green-200 bg-green-50 p-6">
          <h1 className="text-2xl font-semibold text-green-900">Documento cargado</h1>
          <p className="mt-2 text-sm text-green-800">El documento quedó cargado y listo para buscarse.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`/documentos?id=${encodeURIComponent(successDocumentoId)}`} className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400">
              Ver ficha
            </Link>
            <button type="button" onClick={resetForm} className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400">
              Cargar otro
            </button>
          </div>
        </div>
      </main>
    );
  }


  return (
    <main className="p-4 md:p-6">
      <div className="mx-auto max-w-4xl">
        <header className="mb-6">
          <h1 className="text-2xl font-semibold text-slate-900">Cargar documento</h1>
          <p className="mt-2 text-sm text-slate-600">Completá los datos y subí los archivos. Los campos marcados con * son obligatorios.</p>
        </header>

        {catalogsError ? (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4" role="alert">
            <p className="text-sm font-medium text-red-800">No se pudieron cargar los catálogos.</p>
            <p className="mt-1 text-sm text-red-700">{catalogsError}</p>
          </div>
        ) : null}

        {submitError ? (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4" role="alert">
            <p className="text-sm font-medium text-red-800">No se pudo completar la carga.</p>
            <p className="mt-1 text-sm text-red-700">{submitError}</p>
            {canRetry ? (
              <button type="button" onClick={() => void handleRetryUploads()} className="mt-3 inline-flex items-center justify-center rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-400">
                Reintentar subida
              </button>
            ) : null}
            {canConfirmOnly ? (
              <button type="button" onClick={() => void handleRetryUploads()} className="mt-3 ml-2 inline-flex items-center justify-center rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-400">
                Reintentar confirmación
              </button>
            ) : null}
          </div>
        ) : null}

        <form className="space-y-6" onSubmit={(e) => void handleSubmit(e)}>
          <section className="rounded-lg border border-slate-200 bg-white p-4 md:p-6">
            <h2 className="text-lg font-semibold text-slate-900">1. Archivos</h2>
            <p className="mt-1 text-sm text-slate-600">Formatos permitidos: PDF, DOCX, JPG, PNG. Máximo {MAX_FILES} archivos, {formatBytes(MAX_FILE_BYTES)} por archivo.</p>
            <div className="mt-4">
              <label htmlFor="archivos" className="block text-sm font-medium text-slate-700">Seleccionar archivos *</label>
              <input id="archivos" name="archivos" type="file" multiple
                accept=".pdf,.docx,.jpg,.jpeg,.png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png"
                onChange={(e) => { void handleFilesSelected(e.target.files); e.currentTarget.value = ""; }}
                disabled={submitting}
                className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-400" />
            </div>
            {selectedFiles.length > 0 ? (
              <ul className="mt-4 divide-y divide-slate-200 rounded-md border border-slate-200">
                {selectedFiles.map((item) => (
                  <li key={item.id} className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{item.file.name}</p>
                      <p className="text-xs text-slate-600">{formatBytes(item.file.size)} · {getFileExtension(item.file.name).replace(".", "").toUpperCase() || "Archivo"}</p>
                      {item.error ? <p className="mt-1 text-xs text-red-700">{item.error}</p> : null}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={["inline-flex rounded-full px-2 py-0.5 text-xs font-medium", item.status === "listo" ? "bg-green-100 text-green-800" : item.status === "subiendo" ? "bg-blue-100 text-blue-800" : item.status === "error" ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700"].join(" ")} aria-live="polite">
                        {item.status === "listo" ? "Listo" : item.status === "subiendo" ? "Subiendo..." : item.status === "error" ? "Error" : "Pendiente"}
                      </span>
                      <button type="button" onClick={() => removeFile(item.id)} disabled={submitting} className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60" aria-label={`Quitar ${item.file.name}`}>Quitar</button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No hay archivos seleccionados.</p>
            )}
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4 md:p-6">
            <h2 className="text-lg font-semibold text-slate-900">2. Datos</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label htmlFor="titulo" className="block text-sm font-medium text-slate-700">Título *</label>
                <input id="titulo" name="titulo" type="text" required minLength={3} maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} disabled={submitting}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  placeholder="Ej.: Matemática - Funciones cuadráticas" />
              </div>
              <div>
                <label htmlFor="escuela" className="block text-sm font-medium text-slate-700">Escuela *</label>
                <select id="escuela" name="escuelaId" required value={escuelaId} onChange={(e) => setEscuelaId(e.target.value)} disabled={submitting || catalogsLoading}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400">
                  <option value="">Seleccionar escuela</option>
                  {escuelas.map((escuela) => (<option key={escuela.id} value={escuela.id}>{escuela.sigla ? `${escuela.sigla} - ${escuela.nombre}` : escuela.nombre}</option>))}
                </select>
              </div>
              <div>
                <label htmlFor="tipo" className="block text-sm font-medium text-slate-700">Tipo *</label>
                <select id="tipo" name="tipo" required value={tipo} onChange={(e) => setTipo(e.target.value as DocumentoTipo)} disabled={submitting}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400">
                  {TIPO_OPTIONS.map((option) => (<option key={option.value} value={option.value}>{option.label}</option>))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label htmlFor="descripcion" className="block text-sm font-medium text-slate-700">Descripción</label>
                <textarea id="descripcion" name="descripcion" rows={3} maxLength={1000} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} disabled={submitting}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400"
                  placeholder="Opcional. Detalle breve del contenido." />
              </div>
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="buscar-materia" className="block text-sm font-medium text-slate-700">Materias * <span className="font-normal text-slate-500">(seleccioná al menos una)</span></label>
                  <span className="text-xs text-slate-500">{materiaIds.length} seleccionada(s)</span>
                </div>
                <input id="buscar-materia" type="text" value={materiaQuery} onChange={(e) => setMateriaQuery(e.target.value)} disabled={submitting || catalogsLoading} placeholder="Buscar materia..."
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                <div className="mt-2 max-h-48 overflow-auto rounded-md border border-slate-200 bg-slate-50 p-2">
                  {catalogsLoading ? <p className="px-2 py-1 text-sm text-slate-500">Cargando materias...</p> : filteredMaterias.length === 0 ? <p className="px-2 py-1 text-sm text-slate-500">No hay materias para mostrar.</p> : (
                    <ul className="space-y-1">
                      {filteredMaterias.map((materia) => (
                        <li key={materia.id}>
                          <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm text-slate-800 hover:bg-slate-100">
                            <input type="checkbox" checked={materiaIds.includes(materia.id)} onChange={() => toggleMateria(materia.id)} disabled={submitting} className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400" />
                            <span>{materia.nombre}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="buscar-profesor" className="block text-sm font-medium text-slate-700">Profesores <span className="font-normal text-slate-500">(opcional)</span></label>
                  <span className="text-xs text-slate-500">{profesorIds.length} seleccionado(s)</span>
                </div>
                <input id="buscar-profesor" type="text" value={profesorQuery} onChange={(e) => setProfesorQuery(e.target.value)} disabled={submitting || catalogsLoading} placeholder="Buscar profesor..."
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                <div className="mt-2 max-h-48 overflow-auto rounded-md border border-slate-200 bg-slate-50 p-2">
                  {catalogsLoading ? <p className="px-2 py-1 text-sm text-slate-500">Cargando profesores...</p> : filteredProfesores.length === 0 ? <p className="px-2 py-1 text-sm text-slate-500">No hay profesores para mostrar.</p> : (
                    <ul className="space-y-1">
                      {filteredProfesores.map((profesor) => (
                        <li key={profesor.id}>
                          <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm text-slate-800 hover:bg-slate-100">
                            <input type="checkbox" checked={profesorIds.includes(profesor.id)} onChange={() => toggleProfesor(profesor.id)} disabled={submitting} className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400" />
                            <span>{labelProfesor(profesor)}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-medium text-slate-700">Cursos *</h3>
                  <p className="mt-1 text-xs text-slate-500">Agregá al menos un curso. Si dejás la división vacía, aplica a todas las divisiones.</p>
                </div>
                <button type="button" onClick={addCourse} disabled={submitting} className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">Agregar curso</button>
              </div>
              <div className="mt-3 space-y-3">
                {courses.map((course, index) => (
                  <div key={course.id} className="grid gap-3 rounded-md border border-slate-200 p-3 md:grid-cols-[1fr_1fr_1fr_auto]">
                    <div>
                      <label htmlFor={`anio-lectivo-${course.id}`} className="block text-xs font-medium text-slate-700">Año lectivo *</label>
                      <input id={`anio-lectivo-${course.id}`} type="number" min={2000} max={2100} value={course.anioLectivo} onChange={(e) => updateCourse(course.id, { anioLectivo: e.target.value })} disabled={submitting}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                    </div>
                    <div>
                      <label htmlFor={`curso-${course.id}`} className="block text-xs font-medium text-slate-700">Curso</label>
                      <select id={`curso-${course.id}`} value={course.anioCursada} onChange={(e) => updateCourse(course.id, { anioCursada: e.target.value })} disabled={submitting}
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400">
                        {CURSO_OPTIONS.map((option) => (<option key={option.value || "todos"} value={option.value}>{option.label}</option>))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`division-${course.id}`} className="block text-xs font-medium text-slate-700">División</label>
                      <input id={`division-${course.id}`} type="text" maxLength={10} value={course.division} onChange={(e) => updateCourse(course.id, { division: e.target.value.toUpperCase() })} disabled={submitting} placeholder="Ej.: A"
                        className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm uppercase text-slate-900 placeholder:normal-case focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
                    </div>
                    <div className="flex items-end">
                      <button type="button" onClick={() => removeCourse(course.id)} disabled={submitting || courses.length <= 1}
                        className="inline-flex w-full items-center justify-center rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                        aria-label={`Quitar curso ${index + 1}`}>Quitar</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4 md:p-6">
            <h2 className="text-lg font-semibold text-slate-900">3. Palabras clave</h2>
            <p className="mt-1 text-sm text-slate-600">Opcional. Ayudan a encontrar el documento. Máximo {MAX_KEYWORDS} palabras.</p>
            <div className="mt-4">
              <label htmlFor="palabras-clave" className="block text-sm font-medium text-slate-700">Agregar palabra clave</label>
              <input id="palabras-clave" type="text" value={keywordInput} onChange={(e) => setKeywordInput(e.target.value)} onKeyDown={handleKeywordKeyDown}
                disabled={submitting || keywords.length >= MAX_KEYWORDS} placeholder="Escribí y presioná Enter"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400" />
              <p className="mt-1 text-xs text-slate-500">Presioná Enter o coma para agregar.</p>
            </div>
            {keywords.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2" aria-label="Palabras clave seleccionadas">
                {keywords.map((keyword) => (
                  <span key={keyword} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-800">
                    {keyword}
                    <button type="button" onClick={() => removeKeyword(keyword)} disabled={submitting} className="rounded-full px-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400" aria-label={`Quitar palabra clave ${keyword}`}>×</button>
                  </span>
                ))}
              </div>
            ) : null}
            {effectivePdfSuggestionsLoading ? (
              <p className="mt-4 text-sm text-slate-600">Leyendo la primera página del PDF para sugerir palabras clave…</p>
            ) : null}
            {suggestedKeywords.length > 0 ? (
              <div className="mt-4">
                <p className="text-sm font-medium text-slate-700">Sugerencias (título y primera página)</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {suggestedKeywords.map((suggestion) => (
                    <button key={suggestion} type="button" onClick={() => addKeyword(suggestion)} disabled={submitting || keywords.length >= MAX_KEYWORDS}
                      className="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">
                      + {suggestion}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-slate-500">Las sugerencias automáticas se toman del título y, si el PDF tiene texto, de la primera página. Los PDF escaneados no se procesan con OCR.</p>
              </div>
            ) : null}
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-4 md:p-6">
            <h2 className="text-lg font-semibold text-slate-900">4. Declaración</h2>
            <div className="mt-4">
              <label className="flex items-start gap-3 text-sm text-slate-800">
                <input type="checkbox" checked={declaracionCatedra} onChange={(e) => setDeclaracionCatedra(e.target.checked)} disabled={submitting} className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400" />
                <span>Confirmo que este material es de cátedra y no contiene datos personales. *</span>
              </label>
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={submitting || catalogsLoading} className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">
              {submitting ? "Subiendo documento..." : "Subir documento"}
            </button>
            {canRetry ? (
              <button type="button" onClick={() => void handleRetryUploads()} disabled={submitting} className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:opacity-60">
                Reintentar archivos con error
              </button>
            ) : null}
            {submitting ? <p className="text-sm text-slate-600" role="status" aria-live="polite">Subiendo archivos y confirmando el documento...</p> : null}
          </div>
        </form>
      </div>
    </main>
  );
}

export default function CargarPage() {
  return (
    <RoleGuard allowedRoles={["ADMIN", "PROFESOR"]}>
      <CargarPageContent />
    </RoleGuard>
  );
}
