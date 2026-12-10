import type { Escuela, Materia, Profesor } from "../services/catalogos";
import type { DocumentoTipo } from "../services/documentos";

export type InferenciaDocumento = {
  campos: string[];
  titulo?: string;
  tipo?: DocumentoTipo;
  escuelaId?: string;
  materiaIds?: string[];
  profesorIds?: string[];
  cursos?: { anioLectivo: string; anioCursada: string | null; division: string | null }[];
};

export type PdfTextoResultado = {
  text: string;
  status: "ok" | "sin-texto" | "error" | "no-pdf";
};

const TITLE_STOPWORDS = new Set([
  "para", "profe", "profesor", "profesora", "trabajo", "semana", "cuadernillo", "propuesta", "instancia",
  "cierre", "lectivo", "fotocopia", "documento", "ano", "anos", "grado", "division", "turno", "manana",
  "tarde", "noche", "cpem", "epet", "epea", "jardin", "del", "las", "los", "con", "por", "una", "uno",
  "unes", "unos", "unas", "curso", "ciclo", "basico", "orientado", "taller", "clase", "actividades",
  "actividad", "material", "teorico", "teoria", "practico", "evaluacion", "final",
]);

const COURSE_TOKEN_RE = /^(?:[1-6](?:ro|do|to|vo|mo|ero|ndo|rto)?|primero|segundo|tercero|cuarto|quinto|sexto)$/i;

const PDF_TEXT_STOPWORDS = new Set([
  ...TITLE_STOPWORDS,
  "pagina", "paginas", "ejercicio", "ejercicios", "actividad", "actividades",
  "nombre", "apellido", "fecha", "curso", "colegio", "escuela", "alumno",
  "alumna", "profesor", "profesora", "evaluacion", "tema", "temas",
  "objetivo", "objetivos", "consigna", "consignas", "responder", "completar",
  "leer", "siguiente", "siguientes", "texto", "punto", "puntos",
]);

export function normalizar(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function normalizeKeywordKey(value: string): string {
  return value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
}

export function suggestKeywordsFromTitle(title: string): string[] {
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

export function extractKeywordCandidatesFromText(text: string, limit = 10): string[] {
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

function getFileExtension(name: string): string {
  const index = name.lastIndexOf(".");
  return index < 0 ? "" : name.slice(index).toLowerCase();
}

export async function extraerTextoPrimeraPagina(file: File): Promise<PdfTextoResultado> {
  if (getFileExtension(file.name) !== ".pdf") return { text: "", status: "no-pdf" };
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
      if (text.replace(/\s+/g, "").length < 50) return { text, status: "sin-texto" };
      return { text, status: "ok" };
    } finally {
      await pdf.destroy();
    }
  } catch {
    return { text: "", status: "error" };
  }
}

function inferirTitulo(fileName: string): string | undefined {
  const withoutExt = fileName.replace(/\.[^.]+$/, "");
  // Collapse underscores/dashes/multiple spaces; keep readable punctuation as spaces.
  let cleaned = withoutExt.replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return undefined;
  // Fix common mojibake-free cases only (safe, literal replacements).
  cleaned = cleaned
    .replace(/\bNÂ°/g, "N°")
    .replace(/\bNÂº/g, "Nº");
  cleaned = cleaned.replace(/\s+/g, " ").trim();
  if (cleaned.length < 3) return undefined;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function inferirTipo(fileName: string, text: string): DocumentoTipo | undefined {
  const sources = [normalizar(fileName), normalizar(text)];
  for (const source of sources) {
    if (!source) continue;
    if (/\bpautas?\b/.test(source) && /\binstitucional(?:es)?\b/.test(source)) return "INSTITUCIONAL";
    if (/\bpauta\b/.test(source) || /\bpautas\b/.test(source)) return "INSTITUCIONAL";
    if (/\bpropuesta\b/.test(source)) return "PROPUESTA";
    if (/\btrabajo practico\b/.test(source) || /\btp\b/.test(source) || /\bpractico\b/.test(source) || /\bpractica\b/.test(source)) {
      return "TRABAJO_PRACTICO";
    }
    if (/\bcronograma\b/.test(source)) return "CRONOGRAMA";
  }
  return undefined;
}

function normalizarEscuelaValor(value: string): string {
  // "CPEM N° 31", "CPEM N 31" and "CPEM 31" all normalize to "cpem 31" on both sides.
  return normalizar(value.replace(/\bn\s*[°º.]?\s*(?=\d)/gi, ""));
}

function contieneTokenSecuencia(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const paddedHaystack = ` ${haystack} `;
  const paddedNeedle = ` ${needle} `;
  return paddedHaystack.includes(paddedNeedle);
}

function inferirEscuelaId(haystackRaw: string, escuelas: Escuela[]): string | undefined {
  const haystack = normalizarEscuelaValor(haystackRaw);
  const haystackCompact = haystack.replace(/\s+/g, " ").trim();
  let best: { id: string; score: number } | null = null;
  let secondBestScore = 0;

  for (const escuela of escuelas) {
    const siglaNorm = normalizarEscuelaValor(escuela.sigla ?? "");
    const nombreNorm = normalizarEscuelaValor(escuela.nombre ?? "");
    let score = 0;

    if (siglaNorm.length >= 4 && contieneTokenSecuencia(haystackCompact, siglaNorm)) {
      score = Math.max(score, siglaNorm.length + 100);
    }

    if (nombreNorm.length >= 4 && contieneTokenSecuencia(haystackCompact, nombreNorm)) {
      score = Math.max(score, nombreNorm.length);
    }

    if (score <= 0) continue;
    if (!best || score > best.score) {
      secondBestScore = best?.score ?? 0;
      best = { id: escuela.id, score };
    } else if (score === best.score && best.id !== escuela.id) {
      secondBestScore = score;
    } else if (score > secondBestScore) {
      secondBestScore = score;
    }
  }

  if (!best) return undefined;
  // If two different schools match with same top score, set nothing.
  if (secondBestScore === best.score) return undefined;
  return best.id;
}

function inferirMateriaIds(haystackRaw: string, materias: Materia[]): string[] | undefined {
  const haystack = normalizar(haystackRaw);
  const matches: Array<{ id: string; len: number }> = [];
  for (const materia of materias) {
    const nombreNorm = normalizar(materia.nombre ?? "");
    if (nombreNorm.length < 4) continue;
    if (contieneTokenSecuencia(haystack, nombreNorm)) {
      matches.push({ id: materia.id, len: nombreNorm.length });
    }
  }
  if (matches.length === 0) return undefined;
  const unique = Array.from(new Map(matches.map((m) => [m.id, m])).values());
  unique.sort((a, b) => b.len - a.len);
  return unique.slice(0, 3).map((m) => m.id);
}

function extraerCursoFuente(fileName: string, text: string): string {
  const yearRe = /20\d{2}/;
  const cursoRe = /([1-6])\s*[°º]|(?:\b(?:1ro|2do|3er|4to|5to|6to)\b)|(?:\bano\s*[1-6]\b)|(?:\b[1-6]\s*[a-f]\b)/i;
  if (yearRe.test(fileName) || cursoRe.test(fileName)) return fileName;
  const firstText = text.slice(0, 400);
  if (yearRe.test(firstText) || cursoRe.test(firstText)) return firstText;
  return fileName;
}

function inferirCursos(
  fileName: string,
  text: string,
): { anioLectivo: string; anioCursada: string | null; division: string | null }[] | undefined {
  const source = extraerCursoFuente(fileName, text);

  const yearMatch = source.match(/\b(20\d{2})\b/);
  const anioLectivo = yearMatch?.[1];

  const ordinalMap: Record<string, string> = {
    "1ro": "1", "2do": "2", "3er": "3", "3ro": "3", "4to": "4", "5to": "5", "6to": "6",
    primero: "1", segundo: "2", tercero: "3", cuarto: "4", quinto: "5", sexto: "6",
  };

  let anioCursada: string | null = null;
  let division: string | null = null;

  // Patterns with explicit curso marker and optional division.
  const patterns: RegExp[] = [
    /\b([1-6])\s*[°º]\s*([A-Fa-f])\b/,
    /\b([1-6])\s*[°º]\b/,
    /\b(1ro|2do|3er|3ro|4to|5to|6to)\s*([A-Fa-f])\b/i,
    /\b(1ro|2do|3er|3ro|4to|5to|6to)\b/i,
    /\baño\s*([1-6])\s*([A-Fa-f])\b/i,
    /\bano\s*([1-6])\s*([A-Fa-f])\b/i,
    /\baño\s*([1-6])\b/i,
    /\bano\s*([1-6])\b/i,
    /\b([1-6])\s+([A-Fa-f])\b/,
  ];

  for (const pattern of patterns) {
    const match = source.match(pattern);
    if (!match) continue;
    const rawCurso = match[1];
    const rawDiv = match[2];
    const mapped = ordinalMap[rawCurso.toLowerCase()] ?? rawCurso;
    if (!/^[1-6]$/.test(mapped)) continue;
    anioCursada = mapped;
    if (rawDiv && /^[A-Fa-f]$/.test(rawDiv)) {
      division = rawDiv.toUpperCase();
    }
    break;
  }

  // Only set cursos when anioCursada was found.
  if (!anioCursada) return undefined;

  // A missing year is returned as "" and the caller keeps the row's current-year default.
  return [{ anioLectivo: anioLectivo ?? "", anioCursada, division }];
}

function dividirNombresProfesores(chunk: string): string[] {
  return chunk
    .split(/\s+y\s+|,|&|\s+e\s+/i)
    .map((p) => p.trim())
    .filter((p) => p.length >= 3);
}

function normalizarTokenNombre(value: string): string {
  return normalizar(value);
}

function inferirProfesorIds(fileName: string, text: string, profesores: Profesor[]): string[] | undefined {
  const haystack = `${fileName}\n${text.slice(0, 800)}`;
  const candidates: string[] = [];

  const profRe = /(?:profe(?:sor|sora)?s?\.?)\s+([^,;:\n]{3,60})/gi;
  let match: RegExpExecArray | null;
  while ((match = profRe.exec(haystack)) !== null) {
    const chunk = match[1].trim();
    for (const part of dividirNombresProfesores(chunk)) {
      candidates.push(part);
    }
  }

  // Also allow direct surname matching from filename tokens.
  const fileTokens = normalizar(fileName).split(" ").filter((t) => t.length >= 4);
  for (const token of fileTokens) {
    candidates.push(token);
  }

  const found = new Set<string>();
  const result: string[] = [];

  for (const candidate of candidates) {
    if (result.length >= 3) break;
    const candNorm = normalizarTokenNombre(candidate);
    if (!candNorm) continue;
    const candTokens = candNorm.split(" ").filter(Boolean);
    if (candTokens.length === 0) continue;
    const last = candTokens[candTokens.length - 1];
    const first = candTokens.length > 1 ? candTokens[0] : null;

    for (const profesor of profesores) {
      if (result.length >= 3) break;
      if (found.has(profesor.id)) continue;
      const apellidoNorm = normalizarTokenNombre(profesor.apellido ?? "");
      if (!apellidoNorm || apellidoNorm.length < 3) continue;
      if (apellidoNorm !== last) continue;

      const nombreNorm = normalizarTokenNombre(profesor.nombre ?? "");
      if (first) {
        // when first token is present, require it to match nombre
        if (!nombreNorm) continue;
        const nombreTokens = nombreNorm.split(" ").filter(Boolean);
        if (!nombreTokens.includes(first)) continue;
        found.add(profesor.id);
        result.push(profesor.id);
        continue;
      }

      // Single-token candidate: only accept as direct surname match when it is a clear surname token.
      // Avoid matching very short/common tokens; require surname >= 4 and exact token match.
      if (apellidoNorm.length < 4) continue;
      // Ensure this was a surname-like single token from filename/profe pattern.
      // Accept direct surname match.
      found.add(profesor.id);
      result.push(profesor.id);
    }
  }

  return result.length > 0 ? result : undefined;
}

export function inferirDocumento(input: {
  fileName: string;
  text: string;
  escuelas: Escuela[];
  materias: Materia[];
  profesores: Profesor[];
  anioActual: number;
}): InferenciaDocumento {
  const { fileName, text, escuelas, materias, profesores } = input;
  const campos: string[] = [];
  const resultado: InferenciaDocumento = { campos };

  const titulo = inferirTitulo(fileName);
  if (titulo) {
    resultado.titulo = titulo;
    campos.push("titulo");
  }

  const tipo = inferirTipo(fileName, text);
  if (tipo) {
    resultado.tipo = tipo;
    campos.push("tipo");
  }

  const escuelaId = inferirEscuelaId(`${fileName} ${text}`, escuelas);
  if (escuelaId) {
    resultado.escuelaId = escuelaId;
    campos.push("escuelaId");
  }

  const materiaIds = inferirMateriaIds(`${fileName} ${text}`, materias);
  if (materiaIds && materiaIds.length > 0) {
    resultado.materiaIds = materiaIds;
    campos.push("materiaIds");
  }

  const cursos = inferirCursos(fileName, text);
  if (cursos && cursos.length > 0) {
    resultado.cursos = cursos;
    campos.push("cursos");
  }

  const profesorIds = inferirProfesorIds(fileName, text, profesores);
  if (profesorIds && profesorIds.length > 0) {
    resultado.profesorIds = profesorIds;
    campos.push("profesorIds");
  }

  return resultado;
}
