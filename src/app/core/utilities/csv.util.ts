/** UTF-8 byte order mark so Excel opens accented and symbol characters correctly. */
export const CSV_BOM = '\uFEFF';

function escapeCell(value: string | number | null | undefined): string {
  const text = String(value ?? '');
  // Neutralise spreadsheet formula injection when a cell starts with =, +, - or @ and is not a plain number.
  const safe = /^[=+\-@]/.test(text) && Number.isNaN(Number(text)) ? `'${text}` : text;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** Builds RFC 4180 compliant CSV text (CRLF line endings) with a leading BOM for Excel. */
export function buildCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const lines = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))];
  return CSV_BOM + lines.join('\r\n');
}
