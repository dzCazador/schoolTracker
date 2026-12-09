export function normalizarTexto(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ñ/g, 'n')
    .replace(/[°ªº.\-_/,;:()[\]{}'"!?¿¡+*#@%&\\|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
