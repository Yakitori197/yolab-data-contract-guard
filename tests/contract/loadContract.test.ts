import { describe, expect, it } from 'vitest';
import { findDataset, parseContract } from '../../src/core/contract/loadContract.js';
import { ConfigError } from '../../src/shared/errors.js';
import { MAX_CONTRACT_BYTES } from '../../src/shared/limits.js';

const VALID = `
version: 1
datasets:
  - name: orders
    format: csv
    columns:
      - name: id
        type: integer
        required: true
`;

describe('parseContract', () => {
  it('parses a valid contract', () => {
    const contract = parseContract(VALID);
    expect(contract.version).toBe(1);
    expect(contract.datasets[0]?.name).toBe('orders');
    expect(findDataset(contract, 'orders')?.format).toBe('csv');
  });

  it('reports YAML syntax errors with a location', () => {
    try {
      parseContract('version: 1\n  bad: : :', 'contracts.yml');
      throw new Error('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      expect((err as ConfigError).location).toContain('contracts.yml');
    }
  });

  it('rejects an unknown property (additionalProperties=false)', () => {
    const yaml = 'version: 1\ndatasets:\n  - name: x\n    format: csv\n    columns:\n      - name: a\n    bogus: true\n';
    expect(() => parseContract(yaml)).toThrow(/不允許的欄位|contract 設定錯誤/);
  });

  it('rejects a wrong version', () => {
    expect(() => parseContract('version: 2\ndatasets: []\n')).toThrow(ConfigError);
  });

  it('rejects an invalid column type enum', () => {
    const yaml = 'version: 1\ndatasets:\n  - name: x\n    format: csv\n    columns:\n      - name: a\n        type: weird\n';
    expect(() => parseContract(yaml)).toThrow(ConfigError);
  });

  it('rejects empty content', () => {
    expect(() => parseContract('')).toThrow(/空的|contract/);
  });

  it('rejects an over-limit ASCII contract by byte length', () => {
    // ASCII: 1 char == 1 byte, so char length and byte length agree.
    const ascii = 'a'.repeat(MAX_CONTRACT_BYTES + 1);
    expect(Buffer.byteLength(ascii, 'utf8')).toBe(ascii.length);
    expect(() => parseContract(ascii)).toThrow(/過大|bytes/);
  });

  it('bounds the contract by UTF-8 byte length, not character count', () => {
    // '好' is 3 UTF-8 bytes. Pick a length that is UNDER the cap in characters
    // but OVER it in bytes — the old char-based check would have let this pass.
    const multibyte = '好'.repeat(Math.ceil(MAX_CONTRACT_BYTES / 3) + 1);
    expect(multibyte.length).toBeLessThan(MAX_CONTRACT_BYTES); // fewer CHARS than the cap
    expect(Buffer.byteLength(multibyte, 'utf8')).toBeGreaterThan(MAX_CONTRACT_BYTES); // more BYTES
    expect(() => parseContract(multibyte)).toThrow(/過大|bytes/);
  });

  it('accepts a multibyte contract whose byte length is within the cap', () => {
    // A valid contract with non-ASCII text well under the byte cap must still parse.
    const yaml = `
version: 1
datasets:
  - name: 訂單
    format: csv
    columns:
      - name: id
        type: integer
        description: 識別碼（唯一）
`;
    expect(Buffer.byteLength(yaml, 'utf8')).toBeLessThan(MAX_CONTRACT_BYTES);
    expect(() => parseContract(yaml)).not.toThrow();
  });
});
