import { describe, expect, it } from 'vitest';
import { SchemaScanner } from '../../src/core/inference/scan.js';
import { DEFAULT_LIMITS } from '../../src/shared/limits.js';
import type { DatasetContract } from '../../src/shared/types.js';

function csvScanner(contract?: DatasetContract): SchemaScanner {
  return new SchemaScanner({ format: 'csv', limits: DEFAULT_LIMITS, contract });
}

describe('SchemaScanner inference', () => {
  it('infers types, nullability, presence and uniqueness', () => {
    const s = csvScanner();
    const header = ['id', 'qty', 'note'];
    s.addRow(header, ['1', '10', 'a']);
    s.addRow(header, ['2', '20', '']);
    s.addRow(header, ['3', '30', 'a']);
    const result = s.finish();
    const cols = Object.fromEntries(result.schema.columns.map((c) => [c.name, c]));

    expect(result.schema.rowCount).toBe(3);
    expect(cols.id?.type).toBe('integer');
    expect(cols.id?.uniqueRatio).toBe(1);
    expect(cols.note?.nullable).toBe(true);
    expect(cols.note?.nullRatio).toBe(0.3333);
    expect(cols.note?.uniqueRatio).toBe(0.5);
  });
});

describe('SchemaScanner resource limits', () => {
  it('aborts when the row limit is exceeded', () => {
    const s = new SchemaScanner({ format: 'csv', limits: { ...DEFAULT_LIMITS, maxRows: 2 } });
    s.addRow(['a'], ['1']);
    s.addRow(['a'], ['2']);
    expect(() => s.addRow(['a'], ['3'])).toThrow(/列數超過上限/);
  });

  it('aborts when the column limit is exceeded', () => {
    const s = new SchemaScanner({ format: 'csv', limits: { ...DEFAULT_LIMITS, maxColumns: 1 } });
    expect(() => s.addRow(['a', 'b'], ['1', '2'])).toThrow(/欄位數超過上限/);
  });

  it('aborts when the cell budget is exceeded', () => {
    const s = new SchemaScanner({ format: 'csv', limits: { ...DEFAULT_LIMITS, maxCells: 2 } });
    s.addRow(['a', 'b'], ['1', '2']);
    expect(() => s.addRow(['a', 'b'], ['3', '4'])).toThrow(/儲存格總數超過上限/);
  });
});

describe('SchemaScanner contract checks (counts only)', () => {
  const dataset: DatasetContract = {
    name: 'd',
    format: 'csv',
    columns: [
      { name: 'code', pattern: 'A[0-9]+' },
      { name: 'qty', min: 1, max: 100 },
      { name: 'status', allowedValues: ['ok', 'no'] },
      { name: 'id', unique: true },
    ],
  };

  it('counts pattern, range, allowed-value and uniqueness violations', () => {
    const s = csvScanner(dataset);
    const header = ['code', 'qty', 'status', 'id'];
    s.addRow(header, ['A1', '5', 'ok', 'x']);
    s.addRow(header, ['B9', '0', 'maybe', 'x']);
    const stats = Object.fromEntries(s.finish().columns.map((c) => [c.schema.name, c]));

    expect(stats.code?.patternViolations).toBe(1);
    expect(stats.qty?.rangeViolations).toBe(1);
    expect(stats.status?.allowedViolations).toBe(1);
    expect(stats.id?.duplicateFound).toBe(true);
  });

  it('rejects an invalid contract pattern with a config error', () => {
    const bad: DatasetContract = { name: 'd', format: 'csv', columns: [{ name: 'c', pattern: '([' }] };
    expect(() => new SchemaScanner({ format: 'csv', limits: DEFAULT_LIMITS, contract: bad })).toThrow(
      /正規表達式/,
    );
  });

  it('accepts repetition-heavy patterns (matched in linear time, no backtracking)', () => {
    // Nested and adjacent/overlapping repetition would blow up a backtracking
    // engine, but the RE2 engine matches them in linear time, so the contract
    // compiles rather than being rejected.
    for (const pattern of ['(a+)+', 'a*a*a*a*a*b', '.*.*.*.*X']) {
      const ok: DatasetContract = { name: 'd', format: 'csv', columns: [{ name: 'c', pattern }] };
      expect(
        () => new SchemaScanner({ format: 'csv', limits: DEFAULT_LIMITS, contract: ok }),
      ).not.toThrow();
    }
  });

  it('rejects a non-regular pattern (backreference / lookaround) with a config error', () => {
    for (const pattern of ['(a)\\1', '(?=a)a+']) {
      const bad: DatasetContract = { name: 'd', format: 'csv', columns: [{ name: 'c', pattern }] };
      expect(() => new SchemaScanner({ format: 'csv', limits: DEFAULT_LIMITS, contract: bad })).toThrow(
        /正規表達式|backreference|lookaround/,
      );
    }
  });
});
