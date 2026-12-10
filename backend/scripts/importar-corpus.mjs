import { createHash, randomUUID } from 'node:crypto';
import { promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const DEFAULT_ORIGEN = path.join(REPO_ROOT, 'Fotocopias de Escuelas');
const DEFAULT_REPORTE_BASE = path.join(REPO_ROOT, 'import-reports');

const EXTENSIONES_SOPORTADAS = new Set(['.pdf', '.docx', '.jpg', '.jpeg', '.png', '.webp']);
const EXTENSIONES_IMAGEN_WHATSAPP = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const SCHOOL_BY_FOLDER = {
  'cpem n 31': { sigla: 'CPEM 31', nombre: 'CPEM N° 31' },
  'epet n 26': { sigla: 'EPET 26', nombre: 'EPET N° 26' },
  'jardin n 67': { sigla: 'JARDIN 67', nombre: 'Jardín N° 67' },
  'epea n 3': { sigla: 'EPEA 3', nombre: 'EPEA N° 3' },
};

const SUBJECT_FOLDER_MAP = [
  { pattern: /area de quimica/i, subjects: ['Química'] },
  { pattern: /trabajo de esi/i, subjects: ['ESI'] },
  { pattern: /trabajo de geografia 5to/i, subjects: ['Geografía'], splitByFilename: true },
  { pattern: /trabajos ciencias sociales/i, subjects: ['Ciencias Sociales'] },
  { pattern: /trabajos de ciencias naturales/i, subjects: ['Ciencias Naturales'] },
  { pattern: /trabajos de lenguaje y produccion/i, subjects: ['Lenguaje y Producción Cultural'], splitByFilename: true },
];

const SUBJECT_KEYWORDS = [
  { pattern: /\bmatematica\b|\bmatemática\b/i, subject: 'Matemática' },
  { pattern: /\binformatica\b|\binformática\b/i, subject: 'Informática' },
  { pattern: /\bquimica\b|\bquímica\b/i, subject: 'Química' },
  { pattern: /\bgeografia\b|\bgeografía\b/i, subject: 'Geografía' },
  { pattern: /\besi\b|educacion sexual/i, subject: 'ESI' },
  { pattern: /\blengua y literatura\b/i, subject: 'Lengua y Literatura' },
  { pattern: /\blenguaje\b|\blenguajes\b|\blengua\b/i, subject: 'Lenguaje y Producción Cultural' },
  { pattern: /\bingles\b|\binglés\b/i, subject: 'Inglés' },
  { pattern: /\bciencias sociales\b|\bsociales\b/i, subject: 'Ciencias Sociales' },
  { pattern: /\bciencias naturales\b|\bnaturales\b|\bbiologia\b|\bbiología\b|\bgenetica\b|\bgenética\b/i, subject: 'Ciencias Naturales' },
  { pattern: /\bcomunicacion y medios\b|\bcomunicación y medios\b/i, subject: 'Comunicación y Medios' },
  { pattern: /\barte\b/i, subject: 'Arte' },
  { pattern: /\beducacion fisica\b|\beducación física\b|\befi\b/i, subject: 'Educación Física' },
];

const TIPO_LABELS = {
  FOTOCOPIA: 'fotocopia',
  TRABAJO_PRACTICO: 'trabajo practico',
  PROPUESTA: 'propuesta',
  CRONOGRAMA: 'cronograma',
  INSTITUCIONAL: 'institucional',
  OTRO: 'otro',
};

function normalizarTexto(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ñ/g, 'n')
    .replace(/[°ªº.\-_/,;:()[\]{}'"!?¿¡+*#@%&\|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function construirSearchText(documento) {
  const partes = [];
  partes.push(documento.titulo);
  if (documento.descripcion) partes.push(documento.descripcion);
  for (const materia of documento.materias ?? []) partes.push(materia.nombre);
  for (const profesor of documento.profesores ?? []) {
    partes.push(profesor.apellido);
    if (profesor.nombre) partes.push(profesor.nombre);
    partes.push(`${profesor.apellido} ${profesor.nombre ?? ''}`.trim());
  }
  if (documento.escuela?.nombre) partes.push(documento.escuela.nombre);
  if (documento.escuela?.sigla) partes.push(documento.escuela.sigla);
  for (const curso of documento.cursos ?? []) {
    partes.push(String(curso.anioLectivo));
    if (curso.anioCursada) {
      partes.push(curso.anioCursada);
      if (curso.division) {
        partes.push(`${curso.anioCursada} ${curso.division}`);
        partes.push(`${curso.anioCursada}${curso.division}`);
      } else {
        partes.push('todas las divisiones');
      }
    }
    if (curso.division) partes.push(curso.division);
  }
  partes.push(TIPO_LABELS[documento.tipo] ?? documento.tipo ?? '');
  for (const palabra of documento.palabrasClave ?? []) partes.push(palabra);
  for (const archivo of documento.archivos ?? []) partes.push(archivo.nombreOriginal);
  return normalizarTexto(partes.filter(Boolean).join(' '));
}

function timestampForPath(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function toPosix(relPath) {
  return relPath.split(path.sep).join('/');
}

function parseArgs(argv) {
  const args = {
    origen: DEFAULT_ORIGEN,
    apply: false,
    reporte: null,
    desdeRevision: null,
    usuario: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') args.apply = true;
    else if (arg === '--origen') args.origen = argv[++i];
    else if (arg === '--reporte') args.reporte = argv[++i];
    else if (arg === '--desde-revision') args.desdeRevision = argv[++i];
    else if (arg === '--usuario') args.usuario = argv[++i];
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`Argumento desconocido: ${arg}`);
  }
  if (!args.reporte) {
    args.reporte = path.join(DEFAULT_REPORTE_BASE, timestampForPath());
  }
  return args;
}

function usage() {
  return [
    'Uso: node --env-file=.env scripts/importar-corpus.mjs [opciones]',
    '  --origen <ruta>          Carpeta raíz del corpus (default: ../Fotocopias de Escuelas)',
    '  --apply                  Escribe en DB/storage (default: dry-run)',
    '  --reporte <ruta>         Carpeta de salida de reportes',
    '  --desde-revision <csv>   CSV editado para aplicar decisiones',
    '  --usuario <usuario>      Usuario ADMIN que ejecuta (requerido con --apply)',
  ].join('\n');
}

function fixMojibake(text) {
  if (!text) return text;
  const replacements = [
    ['Ã¡', 'á'], ['Ã©', 'é'], ['Ã­', 'í'], ['Ã³', 'ó'], ['Ãº', 'ú'],
    ['ÃÁ', 'Á'], ['Ã‰', 'É'], ['Ã', 'Í'], ['Ã“', 'Ó'], ['Ãš', 'Ú'],
    ['Ã±', 'ñ'], ['Ã‘', 'Ñ'], ['Â°', '°'], ['Âº', 'º'], ['Âª', 'ª'],
    ['Ã¼', 'ü'], ['Ãœ', 'Ü'], ['â€™', "'"], ['â€œ', '"'], ['â€\u009d', '"'],
  ];
  let out = String(text);
  for (const [from, to] of replacements) out = out.split(from).join(to);
  // Common broken sequences seen as replacement chars / latin1 mix: "1�" style not recoverable safely.
  return out;
}

function cleanTitle(fileName) {
  const ext = path.extname(fileName);
  let base = fileName.slice(0, -ext.length);
  base = fixMojibake(base);
  base = base.replace(/_/g, ' ');
  base = base.replace(/\s+/g, ' ').trim();
  base = base.replace(/\s*\[\d+\]\s*/g, ' ').replace(/\s+/g, ' ').trim();
  base = base.replace(/\.+$/g, '').trim();
  return base || fileName;
}

function extensionOf(fileName) {
  return path.extname(fileName).toLowerCase();
}

function mimeFromExtension(ext) {
  switch (ext) {
    case '.pdf': return 'application/pdf';
    case '.docx': return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    case '.png': return 'image/png';
    case '.webp': return 'image/webp';
    default: return 'application/octet-stream';
  }
}

async function sha256File(filePath) {
  const buffer = await fs.readFile(filePath);
  const hash = createHash('sha256').update(buffer).digest('hex');
  return { hash, size: buffer.length, buffer };
}

async function sha256FileStream(filePath) {
  // For dry-run we can use readFile for 100MB corpus; keep simple.
  const { hash, size } = await sha256File(filePath);
  return { hash, size };
}

function isHiddenOrSystem(name) {
  if (!name) return false;
  if (name.startsWith('.')) return true;
  if (name.startsWith('~$')) return true;
  const lower = name.toLowerCase();
  return lower === 'thumbs.db' || lower === 'desktop.ini' || lower === '.ds_store';
}

async function walkFiles(rootDir) {
  const results = [];
  async function walk(current) {
    const entries = await fs.readdir(current, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    for (const entry of entries) {
      if (isHiddenOrSystem(entry.name)) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile()) {
        results.push(full);
      }
    }
  }
  await walk(rootDir);
  return results;
}

async function loadExclusiones(configPath) {
  const raw = await fs.readFile(configPath, 'utf8');
  const config = JSON.parse(raw);
  return {
    carpetasExcluidas: (config.carpetasExcluidas ?? []).map((v) => normalizarTexto(v)),
    patronesNombreExcluidos: (config.patronesNombreExcluidos ?? []).map((v) => normalizarTexto(v)),
    rutasRelativasExcluidas: new Set((config.rutasRelativasExcluidas ?? []).map((v) => toPosix(v).toLowerCase())),
  };
}

function isExcludedByConfig(relativePath, fileName, exclusiones) {
  const relPosix = toPosix(relativePath);
  const relLower = relPosix.toLowerCase();
  if (exclusiones.rutasRelativasExcluidas.has(relLower)) {
    return { excluded: true, reason: 'Ruta explícitamente excluida por configuración' };
  }
  const segments = relPosix.split('/').map((s) => normalizarTexto(s));
  for (const folder of exclusiones.carpetasExcluidas) {
    if (segments.includes(folder)) {
      return { excluded: true, reason: `Carpeta excluida: ${folder}` };
    }
  }
  const nameNorm = normalizarTexto(fileName);
  for (const pattern of exclusiones.patronesNombreExcluidos) {
    if (pattern && nameNorm.includes(pattern)) {
      return { excluded: true, reason: `Nombre coincide con patrón sensible: ${pattern}` };
    }
  }
  return { excluded: false, reason: null };
}

function detectSchool(relativePath) {
  const first = toPosix(relativePath).split('/')[0] ?? '';
  const key = normalizarTexto(first);
  return SCHOOL_BY_FOLDER[key] ?? null;
}

function classifyFile(relativePath, fileName, exclusiones) {
  const ext = extensionOf(fileName);
  const exclusion = isExcludedByConfig(relativePath, fileName, exclusiones);
  if (exclusion.excluded) {
    return { clase: 'EXCLUIR_SENSIBLE', decision: 'excluir', motivo: exclusion.reason };
  }
  if (!EXTENSIONES_SOPORTADAS.has(ext)) {
    return { clase: 'REVISAR', decision: 'revisar', motivo: `Extensión no soportada: ${ext || '(sin extensión)'}` };
  }

  const nameNorm = normalizarTexto(fileName);
  const relNorm = normalizarTexto(toPosix(relativePath));

  const isWhatsappImage = EXTENSIONES_IMAGEN_WHATSAPP.has(ext) && nameNorm.includes('whatsapp');
  if (isWhatsappImage) {
    return { clase: 'REVISAR', decision: 'revisar', motivo: 'Imagen de WhatsApp sin contexto identificable' };
  }

  const isPauta = nameNorm.includes('pauta') || relNorm.includes('/pautas');
  if (isPauta) {
    return { clase: 'INSTITUCIONAL', decision: 'revisar', motivo: 'Pauta institucional: requiere confirmación de la bibliotecaria (sin materia ni curso)' };
  }

  return { clase: 'CATEDRA', decision: 'incluir', motivo: '' };
}

function detectSubjects(relativePath, fileName) {
  const relPosix = toPosix(relativePath);
  const parts = relPosix.split('/');
  // parts[0] = school folder, rest are subfolders + filename
  const dirParts = parts.slice(1, -1); // subfolders under school
  const dirNorm = dirParts.map((p) => normalizarTexto(p));
  const fileNorm = normalizarTexto(fileName);

  // Special case: "Trabajos de matematica e informatica" under Geografia 5to => split by filename
  const inMatematicaInformatica = dirNorm.some((p) => p.includes('matematica e informatica'));
  if (inMatematicaInformatica) {
    const found = [];
    if (/\bmatematica\b|\bmatemática\b/i.test(fileName) || /\bifca\b.*matematica/i.test(fileName) || /matematica\s*$/i.test(fileName.replace(path.extname(fileName), ''))) {
      found.push('Matemática');
    }
    if (/\binformatica\b|\binformática\b/i.test(fileName)) found.push('Informática');
    // Some files have "matematica" in name but not explicit; also "POEC_Geografia..." is in that folder (duplicate)
    if (/\bgeografia\b|\bgeografía\b/i.test(fileName)) found.push('Geografía');
    if (/\bgenetica\b|\bgenética\b/i.test(fileName)) found.push('Ciencias Naturales');
    // Fallback: if name contains no subject keyword, try generic keywords
    if (found.length === 0) {
      const generic = subjectsFromKeywords(fileName);
      return { subjects: generic, source: 'nombre de archivo (carpeta mixta matemática/informática)' };
    }
    return { subjects: uniqueStrings(found), source: 'carpeta mixta matemática/informática + nombre' };
  }

  // Folder-based mapping (most specific match first)
  for (const rule of SUBJECT_FOLDER_MAP) {
    if (dirNorm.some((p) => rule.pattern.test(p))) {
      if (rule.splitByFilename) {
        const byName = subjectsFromKeywords(fileName);
        if (byName.length > 0) return { subjects: byName, source: 'carpeta + nombre de archivo' };
      }
      return { subjects: [...rule.subjects], source: 'carpeta' };
    }
  }

  // Root of school (no subject subfolder) or unknown folder: by filename keywords
  const byName = subjectsFromKeywords(fileName);
  if (byName.length > 0) {
    return { subjects: byName, source: dirParts.length === 0 ? 'nombre de archivo (raíz de escuela)' : 'nombre de archivo' };
  }

  // Last resort: if in a known subject folder but no rule matched (shouldn't happen), return empty
  void fileNorm;
  return { subjects: [], source: 'sin coincidencia' };
}

function subjectsFromKeywords(text) {
  // Normalize separators so word boundaries work (underscores/dots are \w in JS).
  const t = String(text ?? '').replace(/[_.]+/g, ' ').replace(/\s+/g, ' ').trim();
  const found = [];
  // Special: "lengua y literatura" before generic lengua/lenguaje
  if (/\blengua y literatura\b/i.test(t)) found.push('Lengua y Literatura');
  if (/\bmatematica\b|\bmatemática\b/i.test(t)) found.push('Matemática');
  if (/\binformatica\b|\binformática\b/i.test(t)) found.push('Informática');
  if (/\bquimica\b|\bquímica\b/i.test(t)) found.push('Química');
  if (/\bgeografia\b|\bgeografía\b/i.test(t)) found.push('Geografía');
  if (/\besi\b|educacion sexual/i.test(t)) found.push('ESI');
  if (/\bingles\b|\binglés\b/i.test(t)) found.push('Inglés');
  if (/\bciencias sociales\b|\bsociales\b/i.test(t)) found.push('Ciencias Sociales');
  if (/\bciencias naturales\b|\bnaturales\b|\bbiologia\b|\bbiología\b|\bgenetica\b|\bgenética\b/i.test(t)) found.push('Ciencias Naturales');
  if (/\bcomunicacion y medios\b|\bcomunicación y medios\b/i.test(t)) found.push('Comunicación y Medios');
  // Arte: avoid matching "parte" etc; require word boundary
  if (/\barte\b/i.test(t)) found.push('Arte');
  if (/\beducacion fisica\b|\beducación física\b|\befi\b/i.test(t)) found.push('Educación Física');
  // Lenguaje/lengua generic only if not already lengua y literatura
  if (!found.includes('Lengua y Literatura') && (/\blenguaje\b|\blenguajes\b/i.test(t) || (/\blengua\b/i.test(t) && !/\blengua y literatura\b/i.test(t)))) {
    found.push('Lenguaje y Producción Cultural');
  } else if (found.includes('Lengua y Literatura') && /\blenguaje\b|\blenguajes\b/i.test(t)) {
    // "LENGUAJES (Lengua y Literatura - Arte)" means both
    if (!found.includes('Lenguaje y Producción Cultural')) found.push('Lenguaje y Producción Cultural');
  }
  return uniqueStrings(found);
}

function uniqueStrings(items) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const key = normalizarTexto(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function extractTeachers(fileName) {
  const base = cleanTitle(fileName);
  // Match teacher marker and capture the following name blob.
  const re = /\b(?:profesores?|profesor(?:as?|es)?|profes?|profe)\s*\.?\s*:?\s+(.+)$/i;
  const m = base.match(re);
  if (!m) return [];

  let blob = m[1].trim();
  // Trim trailing noise
  blob = blob.replace(/\s*[-–—]\s*$/g, '').trim();
  blob = blob.replace(/[.\s]+$/g, '').trim();
  // Cut at obvious non-name tokens that sometimes follow
  blob = blob.split(/\s+-\s+/)[0].trim();
  blob = blob.replace(/\b(cpem|epet|epea|jardin|n[°º]?\s*\d+)\b.*$/i, '').trim();
  // Remove trailing year/course markers accidentally captured? keep conservative
  // Split by y / e / commas
  const parts = blob
    .split(/\s*,\s*y\s+|\s+y\s+|\s+e\s+|,|\/|\s*&\s*/i)
    .map((p) => p.trim())
    .filter(Boolean)
    .filter((p) => p.length >= 2)
    .filter((p) => !/^\d+$/.test(p));

  const teachers = [];
  for (const part of parts) {
    const cleaned = part
      .replace(/^(profesores?|profesor(?:as?|es)?|profes?|profe)\s+/i, '')
      .replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s'´`.-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned || cleaned.length < 2) continue;
    // If it looks like more than 3 words, might be noise; still keep but conservative.
    const words = cleaned.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    // Heuristic: if two words, treat as "Nombre Apellido"? No, unsafe. Store as apellido-only when ambiguous.
    // Better: if single token => apellido. If two tokens and both capitalized-like, keep as apellido=last token? No.
    // Conservative: store the whole extracted text as apellido when ambiguous.
    if (words.length === 1) {
      teachers.push({ apellido: capitalizeName(words[0]), nombre: null, raw: cleaned });
    } else {
      // Could be "Maria Perez" or "Juan Perez" but we don't know. Keep as apellido-only with full text.
      // Exception: if clearly "Nombre Apellido" is impossible to know; safer to store full as apellido.
      teachers.push({ apellido: capitalizeName(cleaned), nombre: null, raw: cleaned });
    }
  }
  return uniqueByTeacher(teachers);
}

function capitalizeName(value) {
  return String(value)
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
    .trim();
}

function uniqueByTeacher(teachers) {
  const seen = new Set();
  const out = [];
  for (const t of teachers) {
    const key = normalizarTexto(`${t.apellido} ${t.nombre ?? ''}`);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

function extractYears(text, mtimeMs) {
  const years = new Set();
  const re = /\b(20\d{2})\b/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const y = Number(m[1]);
    if (y >= 2000 && y <= 2099) years.add(y);
  }
  const result = [...years].sort((a, b) => a - b);
  if (result.length > 0) {
    return { years: result, anioInferido: false };
  }
  // Infer from mtime
  const d = new Date(mtimeMs);
  const y = d.getFullYear();
  if (y >= 2000 && y <= 2099) {
    return { years: [y], anioInferido: true };
  }
  return { years: [], anioInferido: false };
}

function extractCourseTokens(text) {
  const courses = [];
  const seen = new Set();

  function add(anioCursada, division) {
    const a = anioCursada ? String(anioCursada) : null;
    const d = division ? String(division).toUpperCase() : null;
    const key = `${a ?? ''}|${d ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    courses.push({ anioCursada: a, division: d });
  }

  // Normalize text for course matching but keep original for context
  const t = ` ${fixMojibake(text)} `;

  // Patterns like "1°A", "1° A", "2do A", "4to año A"? Common: "2°A 2026", "3° F", "1 A"
  // Also "1er Año F" (division after Año?) - tricky.
  // Also "4A", "2D" standalone tokens.
  const patterns = [
    // 1°A / 1ºA / 1° A / 1ro A / 2do A / 3er A / 4to A / 5to A / 6to A / 1era A
    /\b([1-6])\s*(?:°|º|ro|do|to|er|era|ero|da|ta|avo|vo|mo|no)\.?\s*(?:año|ano|a|grado)?\s*([A-F])\b/gi,
    // 1° / 1ro / 2do without division
    /\b([1-6])\s*(?:°|º)\s*([A-F])\b/gi,
    // "1er Año B" / "2do año D"
    /\b([1-6])\s*(?:er|do|ro|to|ta|ra|da|vo|no|mo)\s+año\s+([A-F])\b/gi,
    // "1 A" / "2D" (digit + space? + letter) - be careful not to match "N 31"
    /\b([1-6])\s+([A-F])\b/g,
    // "IFCA 4A -"
    /\b([1-6])([A-F])\b/g,
  ];

  for (const re of patterns) {
    let m;
    while ((m = re.exec(t)) !== null) {
      const num = Number(m[1]);
      const div = (m[2] || '').toUpperCase();
      if (num < 1 || num > 6) continue;
      if (!/^[A-F]$/.test(div)) continue;
      // Avoid false positive "2 C" in some contexts? low risk.
      add(String(num), div);
    }
  }

  // If no course+division found, try course only
  if (courses.length === 0) {
    const reCourseOnly = /\b([1-6])\s*(?:°|º|ro|do|to|er|era|ero|da|ta|vo|no|mo|avo)\b/gi;
    let m;
    while ((m = reCourseOnly.exec(t)) !== null) {
      const num = Number(m[1]);
      if (num >= 1 && num <= 6) add(String(num), null);
    }
  }
  // Also handle "1er Año" without division
  if (courses.length === 0) {
    const reAno = /\b([1-6])\s*(?:er|do|ro|to|ta|ra|da|vo|no|mo)\s+año\b/gi;
    let m;
    while ((m = reAno.exec(t)) !== null) {
      const num = Number(m[1]);
      if (num >= 1 && num <= 6) add(String(num), null);
    }
  }

  // Post-filter false positives: "N 31" etc not matched by our patterns (we require 1-6).
  // Avoid picking up "1" from "T.PRACTICO_N°1" as course when it looks like TP number? 
  // Heuristic: if the only match is "1" with no division and text has "TP N°1" / "N°1" near it, drop it.
  const filtered = courses.filter((c) => {
    if (c.anioCursada === '1' && !c.division) {
      // if appears as N°1 / N 1 / N° 1 / TP 1 etc, probably not a course
      if (/\b(?:n|n°|nº|tp|t\.p\.?|trabajo practico)\s*1\b/i.test(t)) {
        // but also could be "1° año" which we want - that was caught above; this is the plain "1"
        // only drop if there is no explicit course marker
        if (!/\b1\s*(?:°|º|ro|er|era|ero|año|ano)\b/i.test(t)) return false;
      }
    }
    return true;
  });

  // Deduplicate again
  const seen2 = new Set();
  const out = [];
  for (const c of filtered) {
    const key = `${c.anioCursada ?? ''}|${c.division ?? ''}`;
    if (seen2.has(key)) continue;
    seen2.add(key);
    out.push(c);
  }
  return out;
}

function detectTipo(fileName) {
  const nameNorm = normalizarTexto(fileName);
  if (nameNorm.includes('pauta')) return { tipo: 'INSTITUCIONAL', cierto: true };
  if (nameNorm.includes('propuesta')) return { tipo: 'PROPUESTA', cierto: true };
  if (nameNorm.includes('cronograma')) return { tipo: 'CRONOGRAMA', cierto: true };
  if (/\btp\b/.test(nameNorm) || nameNorm.includes('trabajo practico') || /\bt p\b/.test(nameNorm)) {
    return { tipo: 'TRABAJO_PRACTICO', cierto: true };
  }
  // IFCA / material general => FOTOCOPIA as default for catedra docs
  return { tipo: 'FOTOCOPIA', cierto: false };
}

function buildCourseRows(years, courseTokens, anioInferido) {
  // If we have years and courses: cross product
  // If we have years but no courses: rows with year only
  // If we have courses but no years: will be handled by caller (shouldn't happen because we infer)
  const rows = [];
  if (years.length === 0 && courseTokens.length === 0) return rows;
  const effectiveYears = years.length > 0 ? years : [null];
  if (courseTokens.length > 0) {
    for (const y of effectiveYears) {
      for (const c of courseTokens) {
        rows.push({
          anioLectivo: y,
          anioCursada: c.anioCursada,
          division: c.division,
          anioInferido,
        });
      }
    }
  } else {
    for (const y of effectiveYears) {
      rows.push({ anioLectivo: y, anioCursada: null, division: null, anioInferido });
    }
  }
  return rows;
}

function summarizeCourse(row) {
  if (!row) return '';
  const parts = [];
  if (row.anioLectivo) parts.push(String(row.anioLectivo));
  if (row.anioCursada) {
    let c = `${row.anioCursada}°`;
    if (row.division) c += row.division;
    parts.push(c);
  }
  return parts.join(' ');
}

function summarizeCourses(rows) {
  return rows.map(summarizeCourse).filter(Boolean).join(' | ');
}

function formatTeachers(teachers) {
  return teachers.map((t) => `${t.apellido}${t.nombre ? `, ${t.nombre}` : ''}`.trim()).join(' | ');
}

function formatSubjects(subjects) {
  return subjects.join(' | ');
}

async function analyzeCorpus(files, origen, exclusiones) {
  const records = [];
  for (const fullPath of files) {
    const relativePath = toPosix(path.relative(origen, fullPath));
    const fileName = path.basename(fullPath);
    const ext = extensionOf(fileName);
    const stat = await fs.stat(fullPath);
    const { hash, size } = await sha256FileStream(fullPath);

    const base = {
      ruta_relativa: relativePath,
      ruta_absoluta: fullPath,
      nombre_original: fileName,
      extension: ext,
      sha256: hash,
      tamanio_bytes: size,
      mtime_iso: stat.mtime.toISOString(),
    };

    const classification = classifyFile(relativePath, fileName, exclusiones);
    const school = detectSchool(relativePath);
    const title = cleanTitle(fileName);
    const tipoInfo = detectTipo(fileName);

    let materias = [];
    let materiaSource = '';
    let profesores = [];
    let courseRows = [];
    let anioInferido = false;

    if (classification.clase === 'CATEDRA') {
      const subj = detectSubjects(relativePath, fileName);
      materias = subj.subjects;
      materiaSource = subj.source;
      profesores = extractTeachers(fileName);
      const yearInfo = extractYears(`${fileName} ${relativePath}`, stat.mtimeMs);
      anioInferido = yearInfo.anioInferido;
      const courseTokens = extractCourseTokens(fileName);
      courseRows = buildCourseRows(yearInfo.years, courseTokens, anioInferido);
    } else if (classification.clase === 'INSTITUCIONAL') {
      // No materia, no curso. Still extract year if present? not needed; keep empty.
      const yearInfo = extractYears(`${fileName}`, stat.mtimeMs);
      anioInferido = false; // not relevant
      void yearInfo;
    } else {
      // REVISAR / EXCLUIR_SENSIBLE - try to extract minimal info for report usefulness
      const subj = detectSubjects(relativePath, fileName);
      materias = subj.subjects;
      materiaSource = subj.source;
      profesores = extractTeachers(fileName);
      const yearInfo = extractYears(`${fileName} ${relativePath}`, stat.mtimeMs);
      anioInferido = yearInfo.anioInferido;
      const courseTokens = extractCourseTokens(fileName);
      courseRows = buildCourseRows(yearInfo.years, courseTokens, anioInferido);
    }

    // Determine decision adjustments
    let decision = classification.decision;
    let motivo = classification.motivo;
    let tipo = tipoInfo.tipo;

    if (classification.clase === 'CATEDRA') {
      const reasons = [];
      if (materias.length === 0) {
        reasons.push('Sin materia');
      }
      if (courseRows.length === 0) {
        reasons.push('Sin año/curso detectable');
      }
      if (!tipoInfo.cierto && tipo === 'FOTOCOPIA') {
        // Default is fine, but mark as slightly uncertain? No, FOTOCOPIA is acceptable default.
        // only mark OTRO as uncertain
      }
      if (tipo === 'OTRO') {
        reasons.push('Tipo incierto');
      }
      if (anioInferido) {
        reasons.push(`Año lectivo inferido por fecha de modificación (${courseRows[0]?.anioLectivo ?? '?'})`);
      }
      if (reasons.length > 0 && (materias.length === 0 || tipo === 'OTRO')) {
        decision = 'revisar';
      }
      // anioInferido alone doesn't force revisar; it is flagged in report.
      if (reasons.length > 0) {
        motivo = reasons.join('; ');
      }
    }

    // Unsupported extension already classified as REVISAR.

    records.push({
      ...base,
      clase: classification.clase,
      decision,
      escuela: school,
      materias,
      materia_source: materiaSource,
      profesores,
      cursos: courseRows,
      anioInferido,
      tipo,
      tipo_cierto: tipoInfo.cierto,
      titulo: title,
      motivo,
      duplicado_de: null,
      grupo_documento: null,
    });
  }
  return records;
}

function markDuplicates(records) {
  const byHash = new Map();
  for (const rec of records) {
    if (!byHash.has(rec.sha256)) byHash.set(rec.sha256, []);
    byHash.get(rec.sha256).push(rec);
  }

  for (const [, group] of byHash) {
    if (group.length <= 1) continue;
    // keep one: shortest relative path; tie-break by deeper path (more specific subject folder)
    const sorted = [...group].sort((a, b) => {
      if (a.ruta_relativa.length !== b.ruta_relativa.length) return a.ruta_relativa.length - b.ruta_relativa.length;
      const depthA = a.ruta_relativa.split('/').length;
      const depthB = b.ruta_relativa.split('/').length;
      if (depthA !== depthB) return depthB - depthA;
      return a.ruta_relativa.localeCompare(b.ruta_relativa, 'es');
    });
    const keeper = sorted[0];
    for (const rec of sorted.slice(1)) {
      rec.decision_original = rec.decision;
      rec.decision = 'duplicado';
      rec.duplicado_de = keeper.ruta_relativa;
      rec.motivo = `Duplicado de ${keeper.ruta_relativa}` + (rec.motivo ? `; ${rec.motivo}` : '');
    }
  }
}

function markDocumentGroups(records) {
  // Group docx/pdf pairs in same folder with identical stem.
  const keyToRecords = new Map();
  for (const rec of records) {
    if (rec.decision === 'duplicado') continue;
    if (rec.clase === 'EXCLUIR_SENSIBLE') continue;
    const ext = rec.extension.toLowerCase();
    if (ext !== '.pdf' && ext !== '.docx') continue;
    const dir = path.posix.dirname(rec.ruta_relativa);
    const stem = normalizarTexto(path.posix.basename(rec.ruta_relativa, path.extname(rec.ruta_relativa)));
    const key = `${dir}::${stem}`;
    if (!keyToRecords.has(key)) keyToRecords.set(key, []);
    keyToRecords.get(key).push(rec);
  }

  let groupNum = 0;
  for (const [, group] of keyToRecords) {
    const exts = new Set(group.map((r) => r.extension.toLowerCase()));
    if (group.length === 2 && exts.has('.pdf') && exts.has('.docx')) {
      groupNum += 1;
      const groupId = `grp-${groupNum}`;
      for (const rec of group) rec.grupo_documento = groupId;
    }
    // If more than 2 or same ext, do not group (conservative).
  }
}

function buildSummary(records, errors) {
  const byClass = {};
  const byDecision = {};
  let duplicates = 0;
  let inferredYearCount = 0;
  let excludedCount = 0;
  let revisarCount = 0;
  const newSubjects = new Set();
  const newTeachers = new Set();
  const excluded = [];

  for (const rec of records) {
    byClass[rec.clase] = (byClass[rec.clase] ?? 0) + 1;
    byDecision[rec.decision] = (byDecision[rec.decision] ?? 0) + 1;
    if (rec.decision === 'duplicado') duplicates += 1;
    if (rec.decision === 'excluir' || rec.clase === 'EXCLUIR_SENSIBLE') {
      excludedCount += 1;
      excluded.push({ ruta_relativa: rec.ruta_relativa, motivo: rec.motivo, sha256: rec.sha256 });
    }
    if (rec.decision === 'revisar') revisarCount += 1;
    if (rec.anioInferido && rec.cursos.length > 0) inferredYearCount += 1;
    if (rec.clase === 'CATEDRA' && rec.decision !== 'duplicado') {
      for (const s of rec.materias) newSubjects.add(s);
      for (const t of rec.profesores) newTeachers.add(`${t.apellido}${t.nombre ? `, ${t.nombre}` : ''}`);
    }
  }

  return {
    generado_en: new Date().toISOString(),
    total_archivos: records.length,
    por_clase: byClass,
    por_decision: byDecision,
    duplicados: duplicates,
    anio_inferido: inferredYearCount,
    excluidos: excludedCount,
    revisar: revisarCount,
    materias_propuestas: [...newSubjects].sort((a, b) => a.localeCompare(b, 'es')),
    profesores_propuestos: [...newTeachers].sort((a, b) => a.localeCompare(b, 'es')),
    errores: errors,
    excluidos_detalle: excluded,
  };
}

function csvEscape(value) {
  const s = String(value ?? '');
  if (s.includes(';') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(records) {
  const header = ['ruta_relativa', 'sha256', 'clase', 'decision', 'escuela', 'materias', 'cursos', 'profesores', 'tipo', 'titulo', 'motivo'];
  const lines = [header.join(';')];
  for (const rec of records) {
    const row = [
      rec.ruta_relativa,
      rec.sha256,
      rec.clase,
      rec.decision,
      rec.escuela?.sigla ?? '',
      formatSubjects(rec.materias),
      summarizeCourses(rec.cursos),
      formatTeachers(rec.profesores),
      rec.tipo,
      rec.titulo,
      rec.motivo,
    ];
    lines.push(row.map(csvEscape).join(';'));
  }
  // UTF-8 BOM for Excel
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

async function writeReports(reporteDir, records, errors, mode) {
  await fs.mkdir(reporteDir, { recursive: true });
  const summary = buildSummary(records, errors);
  summary.modo = mode;
  const jsonPath = path.join(reporteDir, 'reporte.json');
  const csvPath = path.join(reporteDir, 'revision.csv');
  await fs.writeFile(jsonPath, JSON.stringify({ resumen: summary, archivos: records.map((r) => ({
    ruta_relativa: r.ruta_relativa,
    sha256: r.sha256,
    clase: r.clase,
    decision: r.decision,
    escuela: r.escuela?.sigla ?? null,
    materias: r.materias,
    cursos: r.cursos,
    profesores: r.profesores,
    tipo: r.tipo,
    titulo: r.titulo,
    motivo: r.motivo,
    duplicado_de: r.duplicado_de,
    grupo_documento: r.grupo_documento,
    anio_inferido: r.anioInferido,
    tamanio_bytes: r.tamanio_bytes,
  })) }, null, 2), 'utf8');
  await fs.writeFile(csvPath, toCsv(records), 'utf8');
  return { jsonPath, csvPath, summary };
}

function parseCsv(text) {
  // Remove BOM
  const clean = text.replace(/^\uFEFF/, '');
  const lines = [];
  let i = 0;
  let field = '';
  let row = [];
  let inQuotes = false;

  function pushField() { row.push(field); field = ''; }
  function pushRow() {
    // Skip completely empty trailing line
    if (row.length === 1 && row[0] === '' && lines.length > 0) { row = []; return; }
    lines.push(row);
    row = [];
  }

  while (i < clean.length) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i += 1; continue;
      }
      field += ch; i += 1; continue;
    }
    if (ch === '"') { inQuotes = true; i += 1; continue; }
    if (ch === ';' || ch === ',') {
      // detect separator from header: prefer ; as spec states
      pushField(); i += 1; continue;
    }
    if (ch === '\r') { pushField(); pushRow(); i += 1; if (clean[i] === '\n') i += 1; continue; }
    if (ch === '\n') { pushField(); pushRow(); i += 1; continue; }
    field += ch; i += 1;
  }
  // last field
  if (field.length > 0 || row.length > 0) { pushField(); pushRow(); }
  return lines.filter((r) => !(r.length === 1 && r[0].trim() === ''));
}

function parseRevisionCsv(filePath) {
  const raw = readFileSync(filePath, 'utf8');
  const lines = parseCsv(raw);
  if (lines.length === 0) return new Map();
  const header = lines[0].map((h) => normalizarTexto(h).replace(/\s+/g, '_'));
  const index = new Map();
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i];
    const row = {};
    for (let c = 0; c < header.length; c += 1) row[header[c]] = cols[c] ?? '';
    const key = (row.ruta_relativa ?? '').trim();
    if (!key) continue;
    index.set(toPosix(key).toLowerCase(), row);
  }
  return index;
}

function parseSubjectsCell(value) {
  return String(value ?? '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseTeachersCell(value) {
  return String(value ?? '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((token) => {
      // "Apellido, Nombre" or just "Apellido"
      const parts = token.split(',').map((p) => p.trim()).filter(Boolean);
      if (parts.length === 2) return { apellido: parts[0], nombre: parts[1], raw: token };
      return { apellido: token, nombre: null, raw: token };
    });
}

function parseCoursesCell(value) {
  // Format: "2026 2°A | 2025 3°" or "2026" or "2026 2°"
  const tokens = String(value ?? '').split('|').map((s) => s.trim()).filter(Boolean);
  const rows = [];
  for (const token of tokens) {
    const yearMatch = token.match(/\b(20\d{2})\b/);
    const anioLectivo = yearMatch ? Number(yearMatch[1]) : null;
    // course+division like 2°A, 2° A, 2A
    let anioCursada = null;
    let division = null;
    const cd = token.match(/\b([1-6])\s*(?:°|º|ro|do|to|er|era|ero)?\s*([A-F])\b/i);
    if (cd) { anioCursada = cd[1]; division = cd[2].toUpperCase(); }
    else {
      const cOnly = token.match(/\b([1-6])\s*(?:°|º|ro|do|to|er|era|ero)?\b/i);
      if (cOnly) anioCursada = cOnly[1];
    }
    if (anioLectivo || anioCursada) {
      rows.push({ anioLectivo, anioCursada, division, anioInferido: false });
    }
  }
  return rows;
}

function applyRevisionOverrides(records, revisionMap) {
  for (const rec of records) {
    const key = rec.ruta_relativa.toLowerCase();
    const row = revisionMap.get(key);
    if (!row) continue;
    rec.revision_aplicada = true;

    const decision = (row.decision ?? '').trim().toLowerCase();
    if (decision) rec.decision = decision;

    const materias = (row.materias ?? '').trim();
    if (materias) rec.materias = parseSubjectsCell(materias);

    const cursos = (row.cursos ?? '').trim();
    if (cursos) rec.cursos = parseCoursesCell(cursos);

    const profesores = (row.profesores ?? '').trim();
    if (profesores) rec.profesores = parseTeachersCell(profesores);

    const tipo = (row.tipo ?? '').trim().toUpperCase();
    if (tipo) rec.tipo = tipo;

    const titulo = (row.titulo ?? '').trim();
    if (titulo) rec.titulo = titulo;

    const motivo = (row.motivo ?? '').trim();
    if (motivo) rec.motivo = motivo;
  }
}

function shouldImportOnApply(rec) {
  if (rec.decision === 'duplicado') return { import: false, reason: 'duplicado' };
  if (rec.decision === 'excluir') return { import: false, reason: 'excluido' };
  if (rec.clase === 'EXCLUIR_SENSIBLE') return { import: false, reason: 'sensible excluido' };
  if (rec.decision === 'incluir') return { import: true, reason: '' };
  if (rec.decision === 'revisar') {
    // Catedra docs missing metadata can be imported as EN_REVISION for human review.
    // Institutional/WhatsApp/unsupported remain out until explicitly confirmed as incluir.
    if (rec.clase === 'CATEDRA') return { import: true, reason: '' };
    return { import: false, reason: 'pendiente confirmación (no auto-incluir)' };
  }
  return { import: false, reason: `decisión desconocida: ${rec.decision}` };
}

function buildDocumentState(rec) {
  if (rec.clase === 'INSTITUCIONAL' && rec.decision === 'incluir') return 'ACTIVO';
  if (rec.decision === 'revisar') return 'EN_REVISION';
  if (rec.materias.length === 0) return 'EN_REVISION';
  if (!rec.tipo) return 'EN_REVISION';
  if (rec.tipo === 'OTRO') return 'EN_REVISION';
  // needs at least some coherent data
  if (rec.clase === 'CATEDRA' && rec.cursos.length === 0) return 'EN_REVISION';
  return 'ACTIVO';
}

function safeFileName(name) {
  return name.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '').slice(0, 120) || 'archivo';
}

function inferContentType(ext) {
  return mimeFromExtension(ext);
}

async function uploadToSupabaseStorage({ supabaseUrl, serviceRoleKey, bucket, objectPath, buffer, contentType }) {
  const endpoint = `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath.split('/').map(encodeURIComponent).join('/')}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${serviceRoleKey}`,
      apikey: serviceRoleKey,
      'Content-Type': contentType || 'application/octet-stream',
      'x-upsert': 'false',
    },
    body: buffer,
  });
  const text = await res.text();
  let payload = {};
  try { payload = text ? JSON.parse(text) : {}; } catch { payload = { message: text }; }
  if (!res.ok) {
    const msg = payload?.message || payload?.error || payload?.msg || `HTTP ${res.status}`;
    throw new Error(`Error subiendo a storage: ${msg}`);
  }
  return payload;
}

async function ensureSchool(prisma, sigla) {
  const school = await prisma.school.findUnique({ where: { sigla } });
  if (!school) {
    throw new Error(`Escuela no encontrada en DB para sigla "${sigla}". Ejecutá el seed antes de aplicar.`);
  }
  return school;
}

async function ensureSubject(prisma, nombre) {
  const nombreNormalizado = normalizarTexto(nombre);
  if (!nombreNormalizado) throw new Error(`Nombre de materia vacío`);
  const existing = await prisma.subject.findUnique({ where: { nombreNormalizado } });
  if (existing) return { subject: existing, created: false };
  const created = await prisma.subject.create({
    data: { nombre: nombre.trim(), nombreNormalizado, pendienteRevision: true },
  });
  return { subject: created, created: true };
}

async function ensureTeacher(prisma, teacher) {
  const apellido = (teacher.apellido ?? '').trim();
  const nombre = (teacher.nombre ?? '').trim() || null;
  const apellidoNormalizado = normalizarTexto(apellido);
  const nombreNormalizado = normalizarTexto(nombre ?? '');
  if (!apellidoNormalizado) throw new Error('Apellido de profesor vacío');
  const existing = await prisma.teacher.findUnique({
    where: {
      apellidoNormalizado_nombreNormalizado: { apellidoNormalizado, nombreNormalizado },
    },
  });
  if (existing) return { teacher: existing, created: false };
  const created = await prisma.teacher.create({
    data: { apellido, nombre, apellidoNormalizado, nombreNormalizado, pendienteRevision: true },
  });
  return { teacher: created, created: true };
}

function buildImportUnits(records) {
  // returns array of { key, records: [rec,...], primary: rec }
  const groups = new Map();
  const units = [];
  for (const rec of records) {
    if (rec.grupo_documento) {
      if (!groups.has(rec.grupo_documento)) groups.set(rec.grupo_documento, []);
      groups.get(rec.grupo_documento).push(rec);
    } else {
      units.push({ key: rec.ruta_relativa, records: [rec], primary: rec });
    }
  }
  for (const [key, recs] of groups) {
    // primary: prefer pdf, then first
    const sorted = [...recs].sort((a, b) => {
      if (a.extension === '.pdf' && b.extension !== '.pdf') return -1;
      if (b.extension === '.pdf' && a.extension !== '.pdf') return 1;
      return a.ruta_relativa.localeCompare(b.ruta_relativa, 'es');
    });
    units.push({ key, records: sorted, primary: sorted[0] });
  }
  return units;
}

async function runApply({ records, errors, reporteDir, usuario, origen }) {
  const databaseUrl = process.env.DATABASE_URL;
  const directUrl = process.env.DIRECT_URL;
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = process.env.STORAGE_BUCKET;
  const maxMb = Number(process.env.UPLOAD_MAX_MB ?? '50');

  if (!databaseUrl || !directUrl) {
    throw new Error('Faltan DATABASE_URL y/o DIRECT_URL en el entorno.');
  }
  if (!supabaseUrl || !serviceRoleKey || !bucket) {
    throw new Error('Faltan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o STORAGE_BUCKET en el entorno (requeridos para --apply).');
  }
  if (!usuario) {
    throw new Error('Falta --usuario <usuario> (requerido para --apply).');
  }
  if (!Number.isFinite(maxMb) || maxMb <= 0) {
    throw new Error('UPLOAD_MAX_MB inválido.');
  }

  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();
  const runId = randomUUID();
  const stats = {
    documentos_creados: 0,
    documentos_ya_existentes: 0,
    archivos_subidos: 0,
    archivos_ya_existentes: 0,
    omitidos: 0,
    errores: 0,
  };

  try {
    const admin = await prisma.user.findUnique({ where: { usuario: usuario.trim().toLowerCase() } });
    if (!admin) throw new Error(`No existe el usuario "${usuario}".`);
    if (!admin.activo) throw new Error(`El usuario "${usuario}" está inactivo.`);

    const units = buildImportUnits(records);
    // Build a quick lookup for records by sha to mark imported
    const recordBySha = new Map();
    for (const rec of records) recordBySha.set(rec.sha256, rec);

    for (const unit of units) {
      const primary = unit.primary;
      const decisionCheck = shouldImportOnApply(primary);
      if (!decisionCheck.import) {
        stats.omitidos += 1;
        for (const rec of unit.records) {
          rec.apply_status = `omitido: ${decisionCheck.reason}`;
        }
        continue;
      }

      // Per-file size check
      const tooBig = unit.records.find((r) => r.tamanio_bytes > maxMb * 1024 * 1024);
      if (tooBig) {
        stats.omitidos += 1;
        const msg = `Archivo supera UPLOAD_MAX_MB (${maxMb} MB): ${tooBig.ruta_relativa}`;
        errors.push(msg);
        for (const rec of unit.records) rec.apply_status = `omitido: ${msg}`;
        continue;
      }

      try {
        // Idempotency: skip files whose sha already exists
        const existingFiles = await prisma.documentFile.findMany({
          where: { sha256: { in: unit.records.map((r) => r.sha256) } },
          select: { sha256: true, documentoId: true },
        });
        const existingShas = new Set(existingFiles.map((f) => f.sha256));
        const missingRecords = unit.records.filter((r) => !existingShas.has(r.sha256));

        if (missingRecords.length === 0) {
          stats.archivos_ya_existentes += unit.records.length;
          stats.documentos_ya_existentes += 1;
          for (const rec of unit.records) rec.apply_status = 'ya importado (sha256 existente)';
          continue;
        }

        // If some files exist and some don't, only upload missing ones into existing doc? 
        // Conservative: if primary exists, skip whole group; else create doc for missing.
        if (existingShas.has(primary.sha256)) {
          stats.archivos_ya_existentes += unit.records.length;
          stats.documentos_ya_existentes += 1;
          for (const rec of unit.records) rec.apply_status = 'ya importado (sha256 existente)';
          continue;
        }

        // Use primary for metadata
        const school = await ensureSchool(prisma, primary.escuela?.sigla);
        const subjectRows = [];
        for (const subjectName of primary.materias) {
          const { subject } = await ensureSubject(prisma, subjectName);
          subjectRows.push(subject);
        }
        const teacherRows = [];
        for (const t of primary.profesores) {
          const { teacher } = await ensureTeacher(prisma, t);
          teacherRows.push(teacher);
        }

        const estado = buildDocumentState(primary);
        const searchText = construirSearchText({
          titulo: primary.titulo,
          descripcion: null,
          tipo: primary.tipo,
          escuela: { nombre: school.nombre, sigla: school.sigla },
          materias: subjectRows.map((s) => ({ nombre: s.nombre })),
          profesores: teacherRows.map((t) => ({ apellido: t.apellido, nombre: t.nombre })),
          cursos: primary.cursos.map((c) => ({ anioLectivo: c.anioLectivo, anioCursada: c.anioCursada, division: c.division })),
          archivos: missingRecords.map((r) => ({ nombreOriginal: r.nombre_original })),
          palabrasClave: [],
        });

        // Upload missing files first
        const uploaded = [];
        for (let idx = 0; idx < missingRecords.length; idx += 1) {
          const rec = missingRecords[idx];
          const buffer = await fs.readFile(rec.ruta_absoluta);
          const computed = createHash('sha256').update(buffer).digest('hex');
          if (computed !== rec.sha256) {
            throw new Error(`SHA256 cambió al leer ${rec.ruta_relativa}`);
          }
          const claveStorage = `import/${runId}/${rec.sha256.slice(0, 12)}-${safeFileName(rec.nombre_original)}`;
          await uploadToSupabaseStorage({
            supabaseUrl,
            serviceRoleKey,
            bucket,
            objectPath: claveStorage,
            buffer,
            contentType: inferContentType(rec.extension),
          });
          uploaded.push({ rec, claveStorage, bufferLength: buffer.length });
        }

        await prisma.$transaction(async (tx) => {
          const doc = await tx.document.create({
            data: {
              titulo: primary.titulo,
              descripcion: null,
              escuelaId: school.id,
              tipo: primary.tipo,
              estado,
              declaracionCatedra: false,
              palabrasClave: [],
              searchText,
              creadoPorId: admin.id,
              actualizadoPorId: admin.id,
            },
          });

          for (const subject of subjectRows) {
            await tx.documentSubject.create({ data: { documentoId: doc.id, materiaId: subject.id } });
          }
          for (const teacher of teacherRows) {
            await tx.documentTeacher.create({ data: { documentoId: doc.id, profesorId: teacher.id } });
          }
          for (const course of primary.cursos) {
            if (!course.anioLectivo) continue;
            await tx.documentCourse.create({
              data: {
                documentoId: doc.id,
                anioLectivo: course.anioLectivo,
                anioCursada: course.anioCursada ?? null,
                division: course.division ?? null,
              },
            });
          }
          for (let idx = 0; idx < uploaded.length; idx += 1) {
            const { rec, claveStorage, bufferLength } = uploaded[idx];
            await tx.documentFile.create({
              data: {
                documentoId: doc.id,
                nombreOriginal: rec.nombre_original,
                claveStorage,
                proveedorStorage: 'SUPABASE',
                mimeType: inferContentType(rec.extension),
                tamanioBytes: bufferLength,
                sha256: rec.sha256,
                documentoEliminado: false,
                orden: idx,
              },
            });
          }
        });

        stats.documentos_creados += 1;
        stats.archivos_subidos += uploaded.length;
        for (const rec of missingRecords) rec.apply_status = 'importado';
        // records in unit but existing (if any partial) marked
        for (const rec of unit.records) {
          if (existingShas.has(rec.sha256)) {
            rec.apply_status = 'ya importado (sha256 existente)';
            stats.archivos_ya_existentes += 1;
          }
        }
      } catch (err) {
        stats.errores += 1;
        const msg = `Error en ${primary.ruta_relativa}: ${err instanceof Error ? err.message : String(err)}`;
        errors.push(msg);
        for (const rec of unit.records) rec.apply_status = `error: ${err instanceof Error ? err.message : String(err)}`;
        console.error(msg);
      }
    }

    const summary = buildSummary(records, errors);
    summary.modo = 'apply';
    summary.run_id = runId;
    summary.apply = stats;

    await prisma.importRun.create({
      data: {
        id: runId,
        modo: 'apply',
        cantidades: summary,
        rutaReporte: reporteDir,
      },
    });

    return { stats, runId };
  } finally {
    await prisma.$disconnect();
  }
}


async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    return;
  }

  const origen = path.resolve(args.origen);
  const reporteDir = path.resolve(args.reporte);
  const configPath = path.join(__dirname, 'importar-corpus.exclusiones.json');

  const origenStat = await fs.stat(origen).catch(() => null);
  if (!origenStat || !origenStat.isDirectory()) {
    throw new Error(`La carpeta de origen no existe o no es un directorio: ${origen}`);
  }

  const exclusiones = await loadExclusiones(configPath);
  console.log(`Origen: ${origen}`);
  console.log(`Reporte: ${reporteDir}`);
  console.log(`Modo: ${args.apply ? 'APPLY (escribe DB/storage)' : 'DRY-RUN (no escribe DB/storage)'}`);

  const files = await walkFiles(origen);
  console.log(`Archivos encontrados (recursivo, sin ocultos/sistema): ${files.length}`);

  const errors = [];
  const records = await analyzeCorpus(files, origen, exclusiones);
  markDuplicates(records);
  markDocumentGroups(records);

  if (args.desdeRevision) {
    const revisionPath = path.resolve(args.desdeRevision);
    const revisionMap = parseRevisionCsv(revisionPath);
    applyRevisionOverrides(records, revisionMap);
    console.log(`Revisión aplicada desde: ${revisionPath} (${revisionMap.size} filas)`);
  }

  // Size check (report only; apply also checks)
  const maxMb = Number(process.env.UPLOAD_MAX_MB ?? '50');
  for (const rec of records) {
    if (rec.tamanio_bytes > maxMb * 1024 * 1024) {
      rec.motivo = (rec.motivo ? rec.motivo + '; ' : '') + `Supera UPLOAD_MAX_MB (${maxMb} MB)`;
      if (rec.decision === 'incluir') rec.decision = 'revisar';
    }
  }

  let applyResult = null;
  if (args.apply) {
    applyResult = await runApply({ records, errors, reporteDir, usuario: args.usuario, origen });
    console.log('Resultado apply:', applyResult.stats);
  }

  let report = await writeReports(reporteDir, records, errors, args.apply ? 'apply' : 'dry-run');
  if (applyResult) {
    // Reescribir reporte con stats de apply
    const { jsonPath, csvPath } = report;
    const summary = report.summary;
    summary.run_id = applyResult.runId;
    summary.apply = applyResult.stats;
    const existing = JSON.parse(await fs.readFile(jsonPath, 'utf8'));
    await fs.writeFile(jsonPath, JSON.stringify({ resumen: summary, archivos: existing.archivos }, null, 2), 'utf8');
    report = { jsonPath, csvPath, summary };
  }
  const { jsonPath, csvPath, summary } = report;

  console.log('');
  console.log('=== RESUMEN ===');
  console.log(JSON.stringify(summary, null, 2));
  console.log('');
  console.log(`Reporte JSON: ${jsonPath}`);
  console.log(`Revisión CSV: ${csvPath}`);
  if (!args.apply) {
    console.log('');
    console.log('Dry-run: no se escribió en DB ni en storage.');
    console.log('Para aplicar (después de revisar el CSV):');
    console.log('  node --env-file=.env scripts/importar-corpus.mjs --apply --usuario <admin> --reporte "<misma-carpeta>" --desde-revision "<ruta>/revision.csv"');
  }
}

main().catch((error) => {
  console.error('Error fatal en importación:', error instanceof Error ? error.message : error);
  if (error instanceof Error && error.stack) console.error(error.stack);
  process.exit(1);
});
