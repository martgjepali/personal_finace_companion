// Small RFC 4180 CSV reader. Runs in the browser: the file never leaves the device.

export interface CsvTable {
  headers: string[];
  rows: string[][];
  delimiter: "," | ";" | "\t";
}

export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_ROWS = 5000;

/** Pick the delimiter that splits the first lines most consistently (commas, semicolons, tabs). */
export function detectDelimiter(text: string): CsvTable["delimiter"] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
  let best: CsvTable["delimiter"] = ",";
  let bestScore = -1;
  for (const d of [",", ";", "\t"] as const) {
    const counts = lines.map((l) => splitLine(l, d).length);
    if (counts[0] < 2) continue;
    const consistent = counts.filter((c) => c === counts[0]).length;
    const score = consistent * 100 + counts[0];
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

function splitLine(line: string, d: string): string[] {
  return parseRecords(line, d)[0] ?? [];
}

/** Parse records, honouring quoted fields with embedded delimiters, quotes ("") and line breaks. */
function parseRecords(text: string, d: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === d) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      out.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    out.push(row);
  }
  return out;
}

export function parseCsv(input: string): CsvTable {
  const text = input.replace(/^﻿/, "");
  const delimiter = detectDelimiter(text);
  const records = parseRecords(text, delimiter)
    .map((r) => r.map((f) => f.trim()))
    .filter((r) => r.some((f) => f !== ""));
  const [headers = [], ...rows] = records;
  const width = headers.length;
  return {
    headers: headers.map((h, i) => h || `Column ${i + 1}`),
    rows: rows.slice(0, MAX_ROWS).map((r) => (r.length >= width ? r.slice(0, width) : [...r, ...Array(width - r.length).fill("")])),
    delimiter,
  };
}
