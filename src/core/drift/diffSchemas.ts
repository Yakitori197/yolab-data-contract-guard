/**
 * Compare two inferred schemas and classify every difference as breaking /
 * warning / info. Used by the `diff` command. A removed column is reported and
 * an added column is reported — the tool never guesses a rename.
 */
import { DEFAULT_ROW_COUNT_DRIFT_THRESHOLD } from '../../shared/limits.js';
import type { ColumnSchema, Finding, InferredSchema, Severity } from '../../shared/types.js';
import { createFinding } from '../findings.js';
import { compareTypes } from './typeCompat.js';

export interface DiffOptions {
  datasetName?: string | undefined;
  enforceColumnOrder?: boolean | undefined;
  rowCountDriftThreshold?: number | undefined;
}

const NULL_RATIO_DELTA = 0.1;

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function byName(schema: InferredSchema): Map<string, ColumnSchema> {
  return new Map(schema.columns.map((c) => [c.name, c]));
}

function commonOrderChanged(baseline: InferredSchema, current: InferredSchema): boolean {
  const inCurrent = new Set(current.columns.map((c) => c.name));
  const inBaseline = new Set(baseline.columns.map((c) => c.name));
  const baseOrder = baseline.columns.filter((c) => inCurrent.has(c.name)).map((c) => c.name);
  const currentOrder = current.columns.filter((c) => inBaseline.has(c.name)).map((c) => c.name);
  if (baseOrder.length !== currentOrder.length) return false;
  for (let i = 0; i < baseOrder.length; i += 1) {
    if (baseOrder[i] !== currentOrder[i]) return true;
  }
  return false;
}

export function diffSchemas(
  baseline: InferredSchema,
  current: InferredSchema,
  options: DiffOptions = {},
): Finding[] {
  const findings: Finding[] = [];
  const dataset = options.datasetName;
  const baseCols = byName(baseline);
  const curCols = byName(current);

  for (const col of baseline.columns) {
    if (!curCols.has(col.name)) {
      findings.push(
        createFinding({
          code: 'column.removed',
          severity: 'breaking',
          category: 'schema',
          message: '欄位已被移除，會破壞既有的資料消費者。',
          location: { dataset, column: col.name, columnIndex: col.index },
        }),
      );
    }
  }

  for (const col of current.columns) {
    if (!baseCols.has(col.name)) {
      findings.push(
        createFinding({
          code: 'column.added',
          severity: 'info',
          category: 'schema',
          message: '新增了相容的欄位（additive change）。',
          location: { dataset, column: col.name, columnIndex: col.index },
        }),
      );
    }
  }

  for (const col of current.columns) {
    const base = baseCols.get(col.name);
    if (!base) continue;

    if (base.type !== col.type) {
      const compat = compareTypes(base.type, col.type);
      const severity: Severity = compat === 'breaking' ? 'breaking' : compat === 'warning' ? 'warning' : 'info';
      const code =
        compat === 'breaking' ? 'type.incompatible' : compat === 'warning' ? 'type.mixed' : 'type.widened';
      const suffix =
        compat === 'breaking' ? '，可能不相容。' : compat === 'warning' ? '，請確認相容性。' : '（相容的擴充）。';
      findings.push(
        createFinding({
          code,
          severity,
          category: 'type',
          message: `型別由 ${base.type} 變為 ${col.type}${suffix}`,
          location: { dataset, column: col.name, columnIndex: col.index },
        }),
      );
    }

    if (!base.nullable && col.nullable) {
      findings.push(
        createFinding({
          code: 'nullable.introduced',
          severity: 'warning',
          category: 'nullability',
          message: '欄位開始出現空值（nullable 由 false 變為 true）。',
          location: { dataset, column: col.name, columnIndex: col.index },
          metrics: { currentNullRatio: col.nullRatio },
        }),
      );
    } else if (Math.abs(col.nullRatio - base.nullRatio) >= NULL_RATIO_DELTA) {
      findings.push(
        createFinding({
          code: 'nullable.ratioChanged',
          severity: 'warning',
          category: 'nullability',
          message: '空值比例出現明顯變化。',
          location: { dataset, column: col.name, columnIndex: col.index },
          metrics: { baselineNullRatio: base.nullRatio, currentNullRatio: col.nullRatio },
        }),
      );
    }
  }

  if (commonOrderChanged(baseline, current)) {
    findings.push(
      createFinding({
        code: options.enforceColumnOrder ? 'column.orderViolation' : 'column.orderChanged',
        severity: options.enforceColumnOrder ? 'breaking' : 'warning',
        category: 'order',
        message: options.enforceColumnOrder
          ? '欄位順序改變，且 contract 要求強制順序。'
          : '欄位順序改變（未強制順序）。',
        location: { dataset },
      }),
    );
  }

  const threshold = options.rowCountDriftThreshold ?? DEFAULT_ROW_COUNT_DRIFT_THRESHOLD;
  if (baseline.rowCount > 0) {
    const changeRatio = Math.abs(current.rowCount - baseline.rowCount) / baseline.rowCount;
    if (changeRatio > threshold) {
      findings.push(
        createFinding({
          code: 'volume.rowCountChanged',
          severity: 'warning',
          category: 'volume',
          message: '資料列數出現異常變化。',
          location: { dataset },
          metrics: {
            baselineRows: baseline.rowCount,
            currentRows: current.rowCount,
            changeRatio: round4(changeRatio),
          },
        }),
      );
    }
  }

  return findings;
}
