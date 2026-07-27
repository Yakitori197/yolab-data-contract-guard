/**
 * Format readers. Each drives a {@link SchemaScanner} from a stream (CSV,
 * NDJSON) or a fully-read string (JSON array). Readers take streams/strings —
 * not file paths — so they are trivially testable with `Readable.from(...)`.
 */
import * as readline from 'node:readline';
import type { Readable } from 'node:stream';
import Papa from 'papaparse';

import { InputError } from '../../shared/errors.js';
import { sanitizeLabel } from '../security/escape.js';
import type { SchemaScanner } from './scan.js';

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * Build the header row. Blank names are auto-named `column_N`; any duplicate or
 * collision (including with a generated name) is a data-quality error — headers
 * are never merged, because merging would silently combine unrelated columns.
 */
function normalizeHeader(row: readonly string[]): string[] {
  const seen = new Set<string>();
  const header = row.map((raw, i) => {
    const trimmed = stripBom(raw ?? '').trim();
    return trimmed === '' ? `column_${i + 1}` : trimmed;
  });
  for (const name of header) {
    if (seen.has(name)) {
      throw new InputError(`CSV 標題列有重複或衝突的欄名：「${sanitizeLabel(name)}」。請讓每個欄名唯一。`);
    }
    seen.add(name);
  }
  return header;
}

/** Pad a short row to the header width (missing trailing cells become empty). */
function padRow(width: number, row: readonly string[]): string[] {
  if (row.length === width) return row as string[];
  const out = new Array<string>(width);
  for (let i = 0; i < width; i += 1) out[i] = row[i] ?? '';
  return out;
}

/** Parse a CSV stream row-by-row into the scanner. */
export function scanCsvStream(stream: Readable, scanner: SchemaScanner): Promise<void> {
  return new Promise((resolve, reject) => {
    let header: string[] | null = null;
    let raggedWarned = false;
    let dataRow = 0;
    let settled = false;
    const finish = (err?: Error): void => {
      if (settled) return;
      settled = true;
      stream.destroy();
      if (err) reject(err);
      else resolve();
    };

    const parser = Papa.parse(Papa.NODE_STREAM_INPUT, {
      header: false,
      skipEmptyLines: 'greedy',
    });

    parser.on('data', (row: string[]) => {
      try {
        if (!header) {
          header = normalizeHeader(row);
          // Register the columns now so a header-only file still yields a schema.
          scanner.registerColumns(header);
          return;
        }
        dataRow += 1;
        if (row.length > header.length) {
          throw new InputError(
            `第 ${dataRow} 筆資料的欄位數多於標題列，可能有未逸出的分隔符或多餘資料。已停止以避免遺漏資料。`,
          );
        }
        if (!raggedWarned && row.length < header.length) {
          raggedWarned = true;
          scanner.addWarning('部分資料列的欄位數少於標題列，缺少的欄位以空值處理。');
        }
        scanner.addRow(header, padRow(header.length, row));
      } catch (err) {
        finish(err as Error);
      }
    });
    parser.on('error', () => finish(new InputError('CSV 解析失敗，檔案格式可能不正確。')));
    parser.on('end', () => {
      if (!header) finish(new InputError('CSV 檔案是空的，沒有標題列，無法推論 schema。'));
      else finish();
    });
    stream.on('error', () => finish(new InputError('讀取檔案時發生錯誤。')));
    stream.pipe(parser);
  });
}

/** Parse an NDJSON stream line-by-line into the scanner. */
export async function scanNdjsonStream(stream: Readable, scanner: SchemaScanner): Promise<void> {
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let lineNo = 0;
  try {
    for await (const rawLine of rl) {
      lineNo += 1;
      const line = stripBom(rawLine).trim();
      if (line === '') continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        throw new InputError(`第 ${lineNo} 行不是有效的 JSON。`);
      }
      addObjectRecord(parsed, scanner, `第 ${lineNo} 行`);
    }
  } finally {
    rl.close();
    stream.destroy();
  }
}

/** Parse a fully-read JSON array-of-objects string into the scanner. */
export function scanJsonArrayText(text: string, scanner: SchemaScanner): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripBom(text));
  } catch {
    throw new InputError('JSON 檔案不是有效的 JSON。');
  }
  if (!Array.isArray(parsed)) {
    throw new InputError('JSON 檔案必須是物件陣列（array of objects）。');
  }
  for (let i = 0; i < parsed.length; i += 1) {
    addObjectRecord(parsed[i], scanner, `第 ${i + 1} 筆`);
  }
}

function addObjectRecord(value: unknown, scanner: SchemaScanner, where: string): void {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new InputError(`${where}不是 JSON 物件。`);
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  const values = keys.map((k) => record[k]);
  scanner.addRow(keys, values);
}
