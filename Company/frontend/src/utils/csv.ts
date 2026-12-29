type Cell = string | number | null | undefined;

function cell(value: Cell): string {
  let text = value === null || value === undefined ? "" : String(value);
  // Spreadsheets run cells that start like a formula, so names can't be trusted.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export const toCsv = (header: string[], rows: Cell[][]) =>
  [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");

export function downloadCsv(filename: string, header: string[], rows: Cell[][]) {
  // The mark at the start tells Excel the file is UTF-8.
  const blob = new Blob(["\uFEFF", toCsv(header, rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
