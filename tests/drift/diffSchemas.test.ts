import { describe, expect, it } from 'vitest';
import { diffSchemas } from '../../src/core/drift/diffSchemas.js';
import type { CellType, ColumnSchema, Finding, InferredSchema } from '../../src/shared/types.js';

function col(name: string, type: CellType, extra: Partial<ColumnSchema> = {}): ColumnSchema {
  return {
    name,
    index: 0,
    type,
    nullable: extra.nullable ?? false,
    presenceRatio: extra.presenceRatio ?? 1,
    nullRatio: extra.nullRatio ?? 0,
    uniqueRatio: 1,
    uniqueRatioApprox: false,
    typeBreakdown: {},
  };
}

function schema(cols: ColumnSchema[], rowCount = 10): InferredSchema {
  return {
    format: 'csv',
    columns: cols.map((c, i) => ({ ...c, index: i })),
    columnCount: cols.length,
    rowCount,
    sampledRows: rowCount,
  };
}

function codes(findings: Finding[]): string[] {
  return findings.map((f) => f.code);
}

describe('diffSchemas', () => {
  it('flags a removed column as breaking and an added column as info', () => {
    const base = schema([col('a', 'string'), col('b', 'integer')]);
    const cur = schema([col('a', 'string'), col('c', 'integer')]);
    const findings = diffSchemas(base, cur);
    const removed = findings.find((f) => f.code === 'column.removed');
    const added = findings.find((f) => f.code === 'column.added');
    expect(removed?.severity).toBe('breaking');
    expect(added?.severity).toBe('info');
  });

  it('classifies type changes by compatibility', () => {
    expect(codes(diffSchemas(schema([col('a', 'integer')]), schema([col('a', 'string')])))).toContain(
      'type.incompatible',
    );
    expect(codes(diffSchemas(schema([col('a', 'integer')]), schema([col('a', 'number')])))).toContain(
      'type.widened',
    );
    expect(codes(diffSchemas(schema([col('a', 'string')]), schema([col('a', 'mixed')])))).toContain(
      'type.mixed',
    );
  });

  it('flags introduced nulls as a warning', () => {
    const base = schema([col('a', 'string', { nullable: false })]);
    const cur = schema([col('a', 'string', { nullable: true, nullRatio: 0.5 })]);
    expect(codes(diffSchemas(base, cur))).toContain('nullable.introduced');
  });

  it('flags order change (warning unless enforced) and volume drift', () => {
    const base = schema([col('a', 'string'), col('b', 'string')], 100);
    const reordered = schema([col('b', 'string'), col('a', 'string')], 100);
    expect(diffSchemas(base, reordered).find((f) => f.code === 'column.orderChanged')?.severity).toBe(
      'warning',
    );
    expect(
      diffSchemas(base, reordered, { enforceColumnOrder: true }).find(
        (f) => f.code === 'column.orderViolation',
      )?.severity,
    ).toBe('breaking');

    const grown = schema([col('a', 'string'), col('b', 'string')], 1000);
    expect(codes(diffSchemas(base, grown))).toContain('volume.rowCountChanged');
  });

  it('reports no findings for identical schemas', () => {
    const s = schema([col('a', 'string'), col('b', 'integer')]);
    expect(diffSchemas(s, s)).toHaveLength(0);
  });
});
