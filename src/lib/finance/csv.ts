const DANGEROUS_CELL = /^[=+\-@]/;

export function safeCsvCell(value: unknown): string {
  let text = value == null ? "" : String(value);
  if (DANGEROUS_CELL.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function createCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows]
    .map((row) => row.map(safeCsvCell).join(","))
    .join("\r\n");
}
