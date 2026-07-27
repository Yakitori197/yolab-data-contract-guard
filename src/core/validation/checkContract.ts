/**
 * Validate a scanned dataset against its contract and classify every violation.
 * Operates purely on the scan result (schema + bounded stats) — the raw data is
 * never revisited and never echoed. Only counts and locations are emitted.
 */
import type { CellType, DatasetContract, Finding } from '../../shared/types.js';
import { createFinding } from '../findings.js';
import type { ColumnStats, ScanResult } from '../inference/scan.js';

/** Conservative "does the actual type satisfy the contract's expected type?". */
export function typeSatisfies(actual: CellType, expected: CellType): boolean {
  if (actual === 'null') return true; // empty column: nullability handles emptiness
  if (actual === expected) return true;
  if (expected === 'mixed') return true;
  if (expected === 'string') return actual !== 'object' && actual !== 'array';
  if (expected === 'number') return actual === 'integer';
  if (expected === 'datetime') return actual === 'date';
  return false;
}

export function checkContract(scan: ScanResult, dataset: DatasetContract): Finding[] {
  const findings: Finding[] = [];
  const datasetName = dataset.name;
  const statsByName = new Map<string, ColumnStats>();
  for (const c of scan.columns) statsByName.set(c.schema.name, c);
  const contractNames = new Set(dataset.columns.map((c) => c.name));
  const rowCount = scan.schema.rowCount;

  for (const col of dataset.columns) {
    const stats = statsByName.get(col.name);

    if (!stats) {
      if (col.required !== false) {
        findings.push(
          createFinding({
            code: 'contract.requiredMissing',
            severity: 'breaking',
            category: 'schema',
            message: '契約要求的必要欄位在資料中不存在。',
            location: { dataset: datasetName, column: col.name },
          }),
        );
      } else {
        findings.push(
          createFinding({
            code: 'contract.optionalMissing',
            severity: 'info',
            category: 'schema',
            message: '契約中的選用欄位在資料中不存在。',
            location: { dataset: datasetName, column: col.name },
          }),
        );
      }
      continue;
    }

    const schema = stats.schema;
    const missingRows = Math.max(0, rowCount - stats.presentCount);
    const emptyCount = missingRows + stats.presentCount - stats.nonNullCount;

    if (col.type !== undefined && !typeSatisfies(schema.type, col.type)) {
      findings.push(
        createFinding({
          code: 'contract.typeIncompatible',
          severity: 'breaking',
          category: 'type',
          message: `型別不相容：契約要求 ${col.type}，實際推論為 ${schema.type}。`,
          location: { dataset: datasetName, column: col.name, columnIndex: schema.index },
        }),
      );
    }

    if (col.nullable === false && emptyCount > 0) {
      findings.push(
        createFinding({
          code: 'contract.nullableViolation',
          severity: 'breaking',
          category: 'nullability',
          message: '契約要求非空（nullable=false），但資料中存在空值或缺漏。',
          location: { dataset: datasetName, column: col.name, columnIndex: schema.index },
          metrics: { emptyCount },
        }),
      );
    }

    if (col.unique === true) {
      if (stats.duplicateFound) {
        findings.push(
          createFinding({
            code: 'contract.uniqueViolation',
            severity: 'breaking',
            category: 'constraint',
            message: '契約要求唯一（unique），但資料中出現重複值。',
            location: { dataset: datasetName, column: col.name, columnIndex: schema.index },
          }),
        );
      } else if (stats.uniqueCapped) {
        // Could not fully verify uniqueness within the tracking budget. A
        // required unique constraint that cannot be verified must NOT silently
        // pass — treat it as breaking.
        findings.push(
          createFinding({
            code: 'contract.uniqueUnverified',
            severity: 'breaking',
            category: 'constraint',
            message: '唯一性因資料量超過追蹤上限而無法完整驗證，視為未通過。請縮小或拆分資料後重試。',
            location: { dataset: datasetName, column: col.name, columnIndex: schema.index },
          }),
        );
      }
    }

    if (stats.allowedViolations > 0) {
      findings.push(
        createFinding({
          code: 'contract.allowedValuesViolation',
          severity: 'breaking',
          category: 'constraint',
          message: '資料中出現不在 allowedValues 清單中的值。',
          location: { dataset: datasetName, column: col.name, columnIndex: schema.index },
          metrics: { violations: stats.allowedViolations },
        }),
      );
    }

    if (stats.rangeViolations > 0) {
      findings.push(
        createFinding({
          code: 'contract.rangeViolation',
          severity: 'breaking',
          category: 'constraint',
          message: '資料中出現超出 min/max 範圍的值。',
          location: { dataset: datasetName, column: col.name, columnIndex: schema.index },
          metrics: { violations: stats.rangeViolations },
        }),
      );
    }

    if (stats.patternViolations > 0) {
      findings.push(
        createFinding({
          code: 'contract.patternViolation',
          severity: 'breaking',
          category: 'constraint',
          message: '資料中出現不符合 pattern 的值。',
          location: { dataset: datasetName, column: col.name, columnIndex: schema.index },
          metrics: { violations: stats.patternViolations },
        }),
      );
    }
  }

  // Columns present in data but not in the contract.
  const allowAdditional = dataset.allowAdditionalColumns === true;
  for (const c of scan.columns) {
    if (contractNames.has(c.schema.name)) continue;
    findings.push(
      createFinding({
        code: allowAdditional ? 'contract.additionalColumnAllowed' : 'contract.additionalColumn',
        severity: allowAdditional ? 'warning' : 'breaking',
        category: 'schema',
        message: allowAdditional
          ? '資料中出現契約未列出的新欄位（allowAdditionalColumns=true）。'
          : '資料中出現契約未允許的額外欄位。',
        location: { dataset: datasetName, column: c.schema.name, columnIndex: c.schema.index },
      }),
    );
  }

  // Column order enforcement.
  if (dataset.enforceColumnOrder === true) {
    const contractOrder = dataset.columns.map((c) => c.name).filter((n) => statsByName.has(n));
    const dataOrder = scan.columns.map((c) => c.schema.name).filter((n) => contractNames.has(n));
    if (!sameOrder(contractOrder, dataOrder)) {
      findings.push(
        createFinding({
          code: 'contract.orderViolation',
          severity: 'breaking',
          category: 'order',
          message: '欄位順序與契約不符，且契約要求強制順序。',
          location: { dataset: datasetName },
        }),
      );
    }
  }

  return findings;
}

function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}
