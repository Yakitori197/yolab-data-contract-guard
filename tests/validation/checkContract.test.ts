import { describe, expect, it } from 'vitest';
import { SchemaScanner } from '../../src/core/inference/scan.js';
import { checkContract, typeSatisfies } from '../../src/core/validation/checkContract.js';
import { DEFAULT_LIMITS } from '../../src/shared/limits.js';
import type { DatasetContract, Finding } from '../../src/shared/types.js';

function scan(dataset: DatasetContract, header: string[], rows: string[][]) {
  const scanner = new SchemaScanner({ format: 'csv', limits: DEFAULT_LIMITS, contract: dataset });
  for (const row of rows) scanner.addRow(header, row);
  return scanner.finish();
}

function codes(findings: Finding[]): string[] {
  return findings.map((f) => f.code);
}

describe('typeSatisfies', () => {
  it('applies conservative widening rules', () => {
    expect(typeSatisfies('integer', 'number')).toBe(true);
    expect(typeSatisfies('number', 'integer')).toBe(false);
    expect(typeSatisfies('date', 'datetime')).toBe(true);
    expect(typeSatisfies('null', 'integer')).toBe(true);
    expect(typeSatisfies('string', 'integer')).toBe(false);
  });
});

describe('checkContract', () => {
  it('passes conforming data with no findings', () => {
    const dataset: DatasetContract = {
      name: 'd',
      format: 'csv',
      columns: [
        { name: 'id', type: 'integer', required: true, nullable: false, unique: true },
        { name: 'status', type: 'string', allowedValues: ['ok', 'no'] },
      ],
    };
    const result = scan(dataset, ['id', 'status'], [['1', 'ok'], ['2', 'no']]);
    expect(checkContract(result, dataset)).toHaveLength(0);
  });

  it('flags a missing required column', () => {
    const dataset: DatasetContract = {
      name: 'd',
      format: 'csv',
      columns: [{ name: 'id', required: true }, { name: 'missing', required: true }],
    };
    const result = scan(dataset, ['id'], [['1']]);
    expect(codes(checkContract(result, dataset))).toContain('contract.requiredMissing');
  });

  it('flags an incompatible type', () => {
    const dataset: DatasetContract = { name: 'd', format: 'csv', columns: [{ name: 'n', type: 'integer' }] };
    const result = scan(dataset, ['n'], [['x'], ['y']]);
    expect(codes(checkContract(result, dataset))).toContain('contract.typeIncompatible');
  });

  it('flags a nullable violation', () => {
    const dataset: DatasetContract = { name: 'd', format: 'csv', columns: [{ name: 'a', nullable: false }] };
    const result = scan(dataset, ['a'], [['1'], ['']]);
    expect(codes(checkContract(result, dataset))).toContain('contract.nullableViolation');
  });

  it('flags a uniqueness violation', () => {
    const dataset: DatasetContract = { name: 'd', format: 'csv', columns: [{ name: 'id', unique: true }] };
    const result = scan(dataset, ['id'], [['x'], ['x']]);
    expect(codes(checkContract(result, dataset))).toContain('contract.uniqueViolation');
  });

  it('flags allowedValues, range and pattern violations', () => {
    const dataset: DatasetContract = {
      name: 'd',
      format: 'csv',
      columns: [
        { name: 'status', allowedValues: ['ok'] },
        { name: 'qty', min: 1 },
        { name: 'code', pattern: 'A[0-9]+' },
      ],
    };
    const result = scan(dataset, ['status', 'qty', 'code'], [['bad', '0', 'ZZ']]);
    const c = codes(checkContract(result, dataset));
    expect(c).toContain('contract.allowedValuesViolation');
    expect(c).toContain('contract.rangeViolation');
    expect(c).toContain('contract.patternViolation');
  });

  it('flags a disallowed additional column', () => {
    const dataset: DatasetContract = {
      name: 'd',
      format: 'csv',
      allowAdditionalColumns: false,
      columns: [{ name: 'a' }],
    };
    const result = scan(dataset, ['a', 'extra'], [['1', '2']]);
    expect(codes(checkContract(result, dataset))).toContain('contract.additionalColumn');
  });

  it('fails (breaking) when a unique constraint cannot be fully verified within a small cap', () => {
    const dataset: DatasetContract = { name: 'd', format: 'csv', columns: [{ name: 'id', unique: true }] };
    const scanner = new SchemaScanner({
      format: 'csv',
      limits: DEFAULT_LIMITS,
      contract: dataset,
      uniqueTrackingCap: 100,
    });
    for (let i = 0; i < 300; i += 1) scanner.addRow(['id'], [`id-${i}`]);
    const findings = checkContract(scanner.finish(), dataset);
    const unverified = findings.find((f) => f.code === 'contract.uniqueUnverified');
    expect(unverified?.severity).toBe('breaking');
  });

  it('does not pass a unique constraint over 200,000 distinct ids under the default cap', () => {
    const dataset: DatasetContract = { name: 'd', format: 'csv', columns: [{ name: 'id', unique: true }] };
    const scanner = new SchemaScanner({ format: 'csv', limits: DEFAULT_LIMITS, contract: dataset });
    for (let i = 0; i < 200_001; i += 1) scanner.addRow(['id'], [`id-${i}`]);
    const findings = checkContract(scanner.finish(), dataset);
    expect(findings.some((f) => f.code === 'contract.uniqueUnverified' && f.severity === 'breaking')).toBe(
      true,
    );
  });

  it('flags an enforced column-order violation', () => {
    const dataset: DatasetContract = {
      name: 'd',
      format: 'csv',
      enforceColumnOrder: true,
      columns: [{ name: 'a' }, { name: 'b' }],
    };
    const result = scan(dataset, ['b', 'a'], [['1', '2']]);
    expect(codes(checkContract(result, dataset))).toContain('contract.orderViolation');
  });
});
