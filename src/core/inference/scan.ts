/**
 * Streaming schema scanner. Rows are pushed in one at a time; nothing about the
 * full dataset is buffered beyond bounded per-column accumulators. Resource
 * limits are enforced incrementally and raise a {@link LimitError} immediately.
 *
 * When a dataset contract is supplied, per-value constraints (allowedValues,
 * pattern, min/max) are checked during the same single pass — only violation
 * COUNTS are kept, never the offending values.
 */
import { LimitError } from '../../shared/errors.js';
import {
  MAX_PATTERN_TEST_LENGTH,
  MAX_UNIQUE_TRACKED,
  MAX_UNIQUE_TRACKED_TOTAL,
  type ResourceLimits,
} from '../../shared/limits.js';
import type {
  CellType,
  ColumnSchema,
  DataFormat,
  DatasetContract,
  InferredSchema,
} from '../../shared/types.js';
import { assertSafePattern, type PatternMatcher } from '../security/regexSafety.js';
import {
  classifyJsonValue,
  classifyString,
  resolveColumnType,
  toComparableNumber,
  toUniquenessKey,
} from './valueType.js';

interface CompiledColumn {
  allowedValues?: Set<string>;
  pattern?: PatternMatcher;
  min?: number;
  max?: number;
}

interface Accumulator {
  name: string;
  index: number;
  presentCount: number;
  nullCount: number;
  nonNullCount: number;
  typeCounts: Map<CellType, number>;
  uniqueKeys: Set<string>;
  uniqueCapped: boolean;
  duplicateFound: boolean;
  min: number | null;
  max: number | null;
  allowedViolations: number;
  patternViolations: number;
  rangeViolations: number;
}

export interface ColumnStats {
  schema: ColumnSchema;
  nonNullCount: number;
  presentCount: number;
  duplicateFound: boolean;
  uniqueCapped: boolean;
  min: number | null;
  max: number | null;
  allowedViolations: number;
  patternViolations: number;
  rangeViolations: number;
}

export interface ScanResult {
  schema: InferredSchema;
  columns: ColumnStats[];
  parseWarnings: string[];
}

export interface ScannerOptions {
  format: DataFormat;
  limits: ResourceLimits;
  contract?: DatasetContract | undefined;
  /** Per-column distinct-value cap (defaults to MAX_UNIQUE_TRACKED). Test hook. */
  uniqueTrackingCap?: number | undefined;
  /** Global distinct-value cap across all columns (defaults to the module total). */
  uniqueTrackingCapTotal?: number | undefined;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function ratio01(n: number): number {
  return Math.min(1, Math.max(0, round4(n)));
}

export class SchemaScanner {
  private readonly accumulators = new Map<string, Accumulator>();
  private readonly compiled = new Map<string, CompiledColumn>();
  private readonly warnings: string[] = [];
  private rowCount = 0;
  private cellCount = 0;
  private globalUniqueCount = 0;
  private readonly uniqueCap: number;
  private readonly globalUniqueCap: number;
  private readonly classify: (value: unknown) => CellType;

  constructor(private readonly options: ScannerOptions) {
    this.uniqueCap = options.uniqueTrackingCap ?? MAX_UNIQUE_TRACKED;
    this.globalUniqueCap = options.uniqueTrackingCapTotal ?? MAX_UNIQUE_TRACKED_TOTAL;
    this.classify =
      options.format === 'csv'
        ? (value) => classifyString(typeof value === 'string' ? value : String(value ?? ''))
        : (value) => classifyJsonValue(value);
    if (options.contract) this.compileContract(options.contract);
  }

  private compileContract(dataset: DatasetContract): void {
    for (const col of dataset.columns) {
      const compiled: CompiledColumn = {};
      if (col.allowedValues) {
        compiled.allowedValues = new Set(col.allowedValues.map((v) => toUniquenessKey(v)));
      }
      if (typeof col.min === 'number') compiled.min = col.min;
      if (typeof col.max === 'number') compiled.max = col.max;
      if (col.pattern !== undefined) {
        compiled.pattern = assertSafePattern(col.pattern, col.name);
      }
      this.compiled.set(col.name, compiled);
    }
  }

  addWarning(message: string): void {
    if (this.warnings.length < 50) this.warnings.push(message);
  }

  /** Register columns (e.g. a CSV header) even before any data rows arrive. */
  registerColumns(names: readonly string[]): void {
    for (const name of names) this.getAccumulator(name);
  }

  /** Push one record. `keys` and `values` are positionally aligned. */
  addRow(keys: readonly string[], values: readonly unknown[]): void {
    this.rowCount += 1;
    if (this.rowCount > this.options.limits.maxRows) {
      throw new LimitError(`資料列數超過上限（${this.options.limits.maxRows} 列）。請縮小或拆分檔案。`);
    }
    this.cellCount += keys.length;
    if (this.cellCount > this.options.limits.maxCells) {
      throw new LimitError(`儲存格總數超過上限（${this.options.limits.maxCells} 格）。請縮小或拆分檔案。`);
    }
    for (let i = 0; i < keys.length; i += 1) {
      const name = keys[i];
      if (name === undefined) continue;
      this.updateAccumulator(this.getAccumulator(name), values[i]);
    }
  }

  private getAccumulator(name: string): Accumulator {
    const existing = this.accumulators.get(name);
    if (existing) return existing;
    if (this.accumulators.size >= this.options.limits.maxColumns) {
      throw new LimitError(`欄位數超過上限（${this.options.limits.maxColumns} 欄）。`);
    }
    const acc: Accumulator = {
      name,
      index: this.accumulators.size,
      presentCount: 0,
      nullCount: 0,
      nonNullCount: 0,
      typeCounts: new Map(),
      uniqueKeys: new Set(),
      uniqueCapped: false,
      duplicateFound: false,
      min: null,
      max: null,
      allowedViolations: 0,
      patternViolations: 0,
      rangeViolations: 0,
    };
    this.accumulators.set(name, acc);
    return acc;
  }

  private updateAccumulator(acc: Accumulator, value: unknown): void {
    acc.presentCount += 1;
    const type = this.classify(value);
    if (type === 'null') {
      acc.nullCount += 1;
      return;
    }
    acc.nonNullCount += 1;
    acc.typeCounts.set(type, (acc.typeCounts.get(type) ?? 0) + 1);

    const key = toUniquenessKey(value);
    if (!acc.uniqueCapped) {
      if (acc.uniqueKeys.has(key)) {
        acc.duplicateFound = true;
      } else if (acc.uniqueKeys.size >= this.uniqueCap || this.globalUniqueCount >= this.globalUniqueCap) {
        // Per-column OR global distinct-value budget hit: stop tracking; the
        // column's uniqueness can no longer be fully verified.
        acc.uniqueCapped = true;
      } else {
        acc.uniqueKeys.add(key);
        this.globalUniqueCount += 1;
      }
    }

    const num = toComparableNumber(value, type);
    if (num !== null) {
      if (acc.min === null || num < acc.min) acc.min = num;
      if (acc.max === null || num > acc.max) acc.max = num;
    }

    const compiled = this.compiled.get(acc.name);
    if (!compiled) return;
    if (compiled.allowedValues && !compiled.allowedValues.has(key)) acc.allowedViolations += 1;
    if (compiled.pattern) {
      const str = typeof value === 'string' ? value : String(value);
      // Matching itself is linear-time (RE2 engine, see regexSafety.ts), so this
      // length cap is not the ReDoS defense — it just bounds total work per value
      // and keeps behaviour predictable: an over-long value is recorded as a
      // violation rather than tested.
      if (str.length > MAX_PATTERN_TEST_LENGTH || !compiled.pattern.test(str)) {
        acc.patternViolations += 1;
      }
    }
    if (num !== null) {
      if (compiled.min !== undefined && num < compiled.min) acc.rangeViolations += 1;
      else if (compiled.max !== undefined && num > compiled.max) acc.rangeViolations += 1;
    }
  }

  finish(): ScanResult {
    const columns: ColumnStats[] = [];
    const schemaColumns: ColumnSchema[] = [];
    for (const acc of this.accumulators.values()) {
      const typeBreakdown: Partial<Record<CellType, number>> = {};
      for (const [t, c] of acc.typeCounts) typeBreakdown[t] = c;

      const colSchema: ColumnSchema = {
        name: acc.name,
        index: acc.index,
        type: resolveColumnType(acc.typeCounts.keys()),
        nullable: acc.nullCount > 0,
        presenceRatio: ratio01(this.rowCount > 0 ? acc.presentCount / this.rowCount : 0),
        nullRatio: ratio01(acc.presentCount > 0 ? acc.nullCount / acc.presentCount : 0),
        uniqueRatio: ratio01(acc.nonNullCount > 0 ? acc.uniqueKeys.size / acc.nonNullCount : 0),
        uniqueRatioApprox: acc.uniqueCapped,
        typeBreakdown,
      };
      schemaColumns.push(colSchema);
      columns.push({
        schema: colSchema,
        nonNullCount: acc.nonNullCount,
        presentCount: acc.presentCount,
        duplicateFound: acc.duplicateFound,
        uniqueCapped: acc.uniqueCapped,
        min: acc.min,
        max: acc.max,
        allowedViolations: acc.allowedViolations,
        patternViolations: acc.patternViolations,
        rangeViolations: acc.rangeViolations,
      });
    }

    const schema: InferredSchema = {
      format: this.options.format,
      columns: schemaColumns,
      columnCount: schemaColumns.length,
      rowCount: this.rowCount,
      sampledRows: this.rowCount,
    };
    return { schema, columns, parseWarnings: [...this.warnings] };
  }
}
