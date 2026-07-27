import { describe, expect, it } from 'vitest';
import { analyzeCheck, analyzeDiff, analyzeInit } from '../src/core/analyze.js';
import { parseContract } from '../src/core/contract/loadContract.js';
import { SchemaScanner } from '../src/core/inference/scan.js';
import { toComparableNumber, toUniquenessKey } from '../src/core/inference/valueType.js';
import {
  escapeMarkdown,
  escapeWorkflowData,
  sanitizeLabel,
} from '../src/core/security/escape.js';
import { checkContract } from '../src/core/validation/checkContract.js';
import { ConfigError } from '../src/shared/errors.js';
import { DEFAULT_LIMITS } from '../src/shared/limits.js';
import type { CellType, ColumnSchema, DatasetContract, InferredSchema } from '../src/shared/types.js';

function col(name: string, type: CellType, extra: Partial<ColumnSchema> = {}): ColumnSchema {
  return {
    name,
    index: extra.index ?? 0,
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
  return { format: 'csv', columns: cols.map((c, i) => ({ ...c, index: i })), columnCount: cols.length, rowCount, sampledRows: rowCount };
}

describe('escape edge cases', () => {
  it('coerces non-strings and neutralizes lone control chars', () => {
    expect(sanitizeLabel(123)).toBe('123');
    expect(sanitizeLabel(undefined)).toBe('');
    expect(escapeWorkflowData(`a${String.fromCharCode(7)}b`)).toBe('a b');
    expect(escapeMarkdown('plain')).toBe('plain');
  });
});

describe('valueType helpers', () => {
  it('builds uniqueness keys and comparable numbers for all shapes', () => {
    expect(toUniquenessKey({ a: 1 })).toContain('a');
    expect(toUniquenessKey(null)).toBe('');
    expect(toComparableNumber(5, 'number')).toBe(5);
  });
});

describe('checkContract additional branches', () => {
  function scan(dataset: DatasetContract, header: string[], rows: string[][]) {
    const scanner = new SchemaScanner({ format: 'csv', limits: DEFAULT_LIMITS, contract: dataset });
    for (const row of rows) scanner.addRow(header, row);
    return scanner.finish();
  }

  it('reports an optional missing column as info', () => {
    const dataset: DatasetContract = {
      name: 'd',
      format: 'csv',
      columns: [{ name: 'a' }, { name: 'opt', required: false }],
    };
    const findings = checkContract(scan(dataset, ['a'], [['1']]), dataset);
    expect(findings.map((f) => f.code)).toContain('contract.optionalMissing');
  });

  it('reports an allowed additional column as a warning', () => {
    const dataset: DatasetContract = {
      name: 'd',
      format: 'csv',
      allowAdditionalColumns: true,
      columns: [{ name: 'a' }],
    };
    const findings = checkContract(scan(dataset, ['a', 'extra'], [['1', '2']]), dataset);
    const extra = findings.find((f) => f.code === 'contract.additionalColumnAllowed');
    expect(extra?.severity).toBe('warning');
  });
});

describe('diffSchemas additional branches', () => {
  it('flags a null-ratio change and skips volume when baseline is empty', async () => {
    const { diffSchemas } = await import('../src/core/drift/diffSchemas.js');
    const base = schema([col('a', 'string', { nullable: true, nullRatio: 0.1 })], 0);
    const cur = schema([col('a', 'string', { nullable: true, nullRatio: 0.5 })], 0);
    const codes = diffSchemas(base, cur).map((f) => f.code);
    expect(codes).toContain('nullable.ratioChanged');
    expect(codes).not.toContain('volume.rowCountChanged');
  });
});

describe('loadContract error branches', () => {
  it('reports a missing required property', () => {
    const yaml = 'version: 1\ndatasets:\n  - format: csv\n    columns:\n      - name: a\n';
    expect(() => parseContract(yaml)).toThrow(ConfigError);
  });

  it('reports a wrong type', () => {
    expect(() => parseContract('version: 1\ndatasets: notanarray\n')).toThrow(ConfigError);
  });
});

describe('analyze orchestration', () => {
  it('runs check, diff and init end to end', () => {
    const dataset: DatasetContract = { name: 'd', format: 'csv', columns: [{ name: 'id', type: 'integer' }] };
    const scanner = new SchemaScanner({ format: 'csv', limits: DEFAULT_LIMITS, contract: dataset });
    scanner.addRow(['id'], ['1']);
    const scan = scanner.finish();

    expect(analyzeCheck(scan, dataset, 'now').command).toBe('check');
    expect(analyzeDiff(scan.schema, scan.schema, {}, 'now').summary.total).toBe(0);
    const init = analyzeInit(scan, { datasetName: 'd', format: 'csv' }, 'now');
    expect(init.contractYaml).toContain('version: 1');
  });
});
