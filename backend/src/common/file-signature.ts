import { createHash } from 'node:crypto';

export const MIME_PDF = 'application/pdf';
export const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const MIME_JPG = 'image/jpeg';
export const MIME_PNG = 'image/png';

export const MIME_EXTENSION: Record<string, string> = {
  [MIME_PDF]: 'pdf',
  [MIME_DOCX]: 'docx',
  [MIME_JPG]: 'jpg',
  [MIME_PNG]: 'png',
};

const ALLOWED_MIMES = new Set([MIME_PDF, MIME_DOCX, MIME_JPG, MIME_PNG]);

export function esMimePermitido(mimeType: string): boolean {
  return ALLOWED_MIMES.has(normalizarMime(mimeType));
}

export function normalizarMime(mimeType: string): string {
  return mimeType.trim().toLowerCase();
}

export function extensionParaMime(mimeType: string): string {
  const ext = MIME_EXTENSION[normalizarMime(mimeType)];
  if (!ext) {
    throw new Error(`Tipo MIME no soportado: ${mimeType}`);
  }
  return ext;
}

export function calcularSha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export function esSha256Hex(value: string): boolean {
  return /^[a-f0-9]{64}$/i.test(value.trim());
}

export function normalizarSha256(value: string): string {
  return value.trim().toLowerCase();
}

export function validarFirmaArchivo(bytes: Buffer, mimeType: string): boolean {
  const mime = normalizarMime(mimeType);
  switch (mime) {
    case MIME_PDF:
      return empiezaCon(bytes, [0x25, 0x50, 0x44, 0x46]); // %PDF
    case MIME_JPG:
      return empiezaCon(bytes, [0xff, 0xd8, 0xff]);
    case MIME_PNG:
      return empiezaCon(bytes, [0x89, 0x50, 0x4e, 0x47]);
    case MIME_DOCX:
      return esDocx(bytes);
    default:
      return false;
  }
}

function empiezaCon(bytes: Buffer, firma: number[]): boolean {
  if (bytes.length < firma.length) return false;
  for (let i = 0; i < firma.length; i += 1) {
    if (bytes[i] !== firma[i]) return false;
  }
  return true;
}

function esDocx(bytes: Buffer): boolean {
  // DOCX is a ZIP container and must contain word/document.xml.
  if (!empiezaCon(bytes, [0x50, 0x4b])) return false;
  const nombres = listarEntradasZip(bytes);
  return nombres.some((nombre) => nombre.toLowerCase() === 'word/document.xml');
}

function listarEntradasZip(bytes: Buffer): string[] {
  const desdeCentralDirectory = listarEntradasDesdeCentralDirectory(bytes);
  if (desdeCentralDirectory.length > 0) return desdeCentralDirectory;
  return listarEntradasDesdeLocalHeaders(bytes);
}

function listarEntradasDesdeCentralDirectory(bytes: Buffer): string[] {
  const eocdOffset = buscarEndOfCentralDirectory(bytes);
  if (eocdOffset < 0) return [];

  const totalEntries = bytes.readUInt16LE(eocdOffset + 10);
  const centralDirOffset = bytes.readUInt32LE(eocdOffset + 16);
  const nombres: string[] = [];

  let offset = centralDirOffset;
  for (let i = 0; i < totalEntries; i += 1) {
    if (offset + 46 > bytes.length) break;
    const signature = bytes.readUInt32LE(offset);
    if (signature !== 0x02014b50) break;

    const fileNameLength = bytes.readUInt16LE(offset + 28);
    const extraFieldLength = bytes.readUInt16LE(offset + 30);
    const commentLength = bytes.readUInt16LE(offset + 32);
    const nameStart = offset + 46;
    const nameEnd = nameStart + fileNameLength;
    if (nameEnd > bytes.length) break;

    nombres.push(bytes.toString('utf8', nameStart, nameEnd));
    offset = nameEnd + extraFieldLength + commentLength;
  }

  return nombres;
}

function buscarEndOfCentralDirectory(bytes: Buffer): number {
  // EOCD record is at least 22 bytes; comment can be up to 65535 bytes.
  const minOffset = Math.max(0, bytes.length - (22 + 65535));
  for (let offset = bytes.length - 22; offset >= minOffset; offset -= 1) {
    if (bytes.readUInt32LE(offset) === 0x06054b50) {
      return offset;
    }
  }
  return -1;
}

function listarEntradasDesdeLocalHeaders(bytes: Buffer): string[] {
  const nombres: string[] = [];
  let offset = 0;

  while (offset + 30 <= bytes.length) {
    const signature = bytes.readUInt32LE(offset);
    if (signature === 0x02014b50 || signature === 0x06054b50) break;
    if (signature !== 0x04034b50) break;

    const generalPurposeFlag = bytes.readUInt16LE(offset + 6);
    const compressionMethod = bytes.readUInt16LE(offset + 8);
    const compressedSize = bytes.readUInt32LE(offset + 18);
    const fileNameLength = bytes.readUInt16LE(offset + 26);
    const extraFieldLength = bytes.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const nameEnd = nameStart + fileNameLength;
    if (nameEnd > bytes.length) break;

    const nombre = bytes.toString('utf8', nameStart, nameEnd);
    nombres.push(nombre);

    let dataStart = nameEnd + extraFieldLength;
    let dataSize = compressedSize;

    // If data descriptor is used, sizes are unknown here; fall back to scanning for next header.
    const usesDataDescriptor = (generalPurposeFlag & 0x0008) !== 0;
    if (usesDataDescriptor) {
      const nextHeader = buscarSiguienteLocalHeader(bytes, dataStart);
      if (nextHeader < 0) break;
      offset = nextHeader;
      continue;
    }

    // ZIP64 placeholder: unable to reliably continue without extra parsing.
    if (compressedSize === 0xffffffff) {
      break;
    }

    // Stored/deflated entries both use compressedSize in local header for traversal.
    void compressionMethod;
    offset = dataStart + dataSize;
  }

  return nombres;
}

function buscarSiguienteLocalHeader(bytes: Buffer, desde: number): number {
  for (let offset = desde; offset + 4 <= bytes.length; offset += 1) {
    const signature = bytes.readUInt32LE(offset);
    if (signature === 0x04034b50 || signature === 0x02014b50 || signature === 0x06054b50) {
      return offset;
    }
  }
  return -1;
}
