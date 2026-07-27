/**
 * File-system adapter (not part of the pure core). Opens data files as a
 * {@link DataSource} for the inference core, enforcing the file-size limit
 * before any content is read. JSON arrays are read whole (after the size check);
 * CSV / NDJSON are streamed.
 */
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';

import type { DataSource } from '../core/index.js';
import { ConfigError, InputError, LimitError } from '../core/index.js';
import { sanitizeLabel } from '../core/index.js';
import type { DataFormat } from '../shared/types.js';
import { MAX_CONTRACT_BYTES, type ResourceLimits } from '../shared/limits.js';

export function detectFormat(path: string, override?: string): DataFormat {
  if (override) {
    if (override === 'csv' || override === 'json' || override === 'ndjson') return override;
    throw new InputError(`不支援的資料格式：${sanitizeLabel(override)}（可用 csv | json | ndjson）。`);
  }
  const lower = path.toLowerCase();
  if (lower.endsWith('.csv')) return 'csv';
  if (lower.endsWith('.ndjson') || lower.endsWith('.jsonl')) return 'ndjson';
  if (lower.endsWith('.json')) return 'json';
  throw new InputError('無法從副檔名判斷格式，請以 --input-format 指定（csv | json | ndjson）。');
}

export async function openDataSource(
  path: string,
  format: DataFormat,
  limits: ResourceLimits,
): Promise<DataSource> {
  let info;
  try {
    info = await stat(path);
  } catch {
    throw new InputError('找不到或無法讀取資料檔。');
  }
  if (!info.isFile()) throw new InputError('指定的資料路徑不是檔案。');
  if (info.size > limits.maxFileSizeBytes) {
    throw new LimitError(`檔案大小超過上限（${limits.maxFileSizeBytes} bytes）。請縮小或拆分檔案。`);
  }

  if (format === 'json') {
    const text = await readFile(path, 'utf8');
    return { format: 'json', text };
  }
  const stream = createReadStream(path, { encoding: 'utf8' });
  return { format, stream };
}

/**
 * Read a contract file as UTF-8 text. The file is stat-ed first and rejected if
 * it exceeds MAX_CONTRACT_BYTES, so an oversized contract is never loaded whole
 * into memory. `parseContract` re-checks the byte length to protect direct
 * library callers. Messages never include the path or file contents.
 */
export async function readContractText(path: string): Promise<string> {
  let info;
  try {
    info = await stat(path);
  } catch {
    throw new InputError('找不到或無法讀取 contract 檔案。');
  }
  if (!info.isFile()) throw new InputError('指定的 contract 路徑不是檔案。');
  if (info.size > MAX_CONTRACT_BYTES) {
    throw new ConfigError(`contract 檔案過大（超過 ${MAX_CONTRACT_BYTES} bytes 的上限）。`);
  }
  try {
    return await readFile(path, 'utf8');
  } catch {
    throw new InputError('找不到或無法讀取 contract 檔案。');
  }
}
