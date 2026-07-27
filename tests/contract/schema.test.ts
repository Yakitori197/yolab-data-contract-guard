import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CONTRACT_SCHEMA } from '../../src/core/contract/contractSchema.js';

describe('contract schema mirror', () => {
  it('the committed schemas/contract.schema.json matches the TS source of truth', () => {
    const path = fileURLToPath(new URL('../../schemas/contract.schema.json', import.meta.url));
    const json = JSON.parse(readFileSync(path, 'utf8')) as unknown;
    expect(json).toEqual(CONTRACT_SCHEMA);
  });

  it('declares the 2020-12 dialect', () => {
    expect((CONTRACT_SCHEMA as { $schema?: string }).$schema).toContain('2020-12');
  });
});
