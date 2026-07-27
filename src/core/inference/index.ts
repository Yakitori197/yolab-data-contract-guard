/**
 * Inference entry point. Callers provide a {@link DataSource} (a stream for CSV
 * / NDJSON, or already-read text for JSON) so the core never opens files itself.
 */
import type { Readable } from 'node:stream';

import type { ResourceLimits } from '../../shared/limits.js';
import type { DatasetContract } from '../../shared/types.js';
import { scanCsvStream, scanJsonArrayText, scanNdjsonStream } from './readers.js';
import { SchemaScanner, type ScanResult } from './scan.js';

export type DataSource =
  | { format: 'csv'; stream: Readable }
  | { format: 'ndjson'; stream: Readable }
  | { format: 'json'; text: string };

export interface InferOptions {
  limits: ResourceLimits;
  contract?: DatasetContract | undefined;
}

export async function inferSchema(source: DataSource, options: InferOptions): Promise<ScanResult> {
  const scanner = new SchemaScanner({
    format: source.format,
    limits: options.limits,
    contract: options.contract,
  });

  if (source.format === 'json') {
    scanJsonArrayText(source.text, scanner);
  } else if (source.format === 'ndjson') {
    await scanNdjsonStream(source.stream, scanner);
  } else {
    await scanCsvStream(source.stream, scanner);
  }

  return scanner.finish();
}

export { SchemaScanner } from './scan.js';
export type { ScanResult, ColumnStats, ScannerOptions } from './scan.js';
export {
  classifyString,
  classifyJsonValue,
  resolveColumnType,
} from './valueType.js';
