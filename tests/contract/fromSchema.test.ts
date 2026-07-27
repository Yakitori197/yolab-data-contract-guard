import { describe, expect, it } from 'vitest';
import { contractFromSchema, stringifyContract } from '../../src/core/contract/fromSchema.js';
import type { InferredSchema } from '../../src/shared/types.js';

const schema: InferredSchema = {
  format: 'csv',
  columnCount: 2,
  rowCount: 3,
  sampledRows: 3,
  columns: [
    {
      name: 'id',
      index: 0,
      type: 'integer',
      nullable: false,
      presenceRatio: 1,
      nullRatio: 0,
      uniqueRatio: 1,
      uniqueRatioApprox: false,
      typeBreakdown: { integer: 3 },
    },
    {
      name: 'note',
      index: 1,
      type: 'string',
      nullable: true,
      presenceRatio: 1,
      nullRatio: 0.33,
      uniqueRatio: 0.5,
      uniqueRatioApprox: false,
      typeBreakdown: { string: 2 },
    },
  ],
};

describe('contractFromSchema', () => {
  it('derives required / nullable and never adds data-value constraints', () => {
    const contract = contractFromSchema(schema, { datasetName: 'orders', format: 'csv' });
    const cols = contract.datasets[0]?.columns ?? [];
    const id = cols.find((c) => c.name === 'id');
    const note = cols.find((c) => c.name === 'note');
    expect(id?.required).toBe(true);
    expect(note?.required).toBe(false); // nulls present -> not required
    expect(note?.nullable).toBe(true);
    // No value-derived constraints are emitted.
    for (const c of cols) {
      expect(c.allowedValues).toBeUndefined();
      expect(c.min).toBeUndefined();
      expect(c.max).toBeUndefined();
      expect(c.pattern).toBeUndefined();
    }
  });

  it('serializes to YAML with a header and no raw values', () => {
    const yaml = stringifyContract(contractFromSchema(schema, { datasetName: 'orders', format: 'csv' }));
    expect(yaml).toContain('version: 1');
    expect(yaml).toContain('No raw data values');
    expect(yaml).toContain('name: id');
  });
});
