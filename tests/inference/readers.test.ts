import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { inferSchema } from '../../src/core/inference/index.js';
import { DEFAULT_LIMITS } from '../../src/shared/limits.js';

function streamFrom(text: string): Readable {
  return Readable.from([text]);
}

describe('CSV reader', () => {
  it('handles quoted fields, embedded commas/newlines and a BOM', async () => {
    const bom = String.fromCharCode(0xfeff);
    const csv = `${bom}a,b\n"x,y","line1\nline2"\n"p","q"\n`;
    const result = await inferSchema({ format: 'csv', stream: streamFrom(csv) }, { limits: DEFAULT_LIMITS });
    expect(result.schema.columns.map((c) => c.name)).toEqual(['a', 'b']);
    expect(result.schema.rowCount).toBe(2);
  });

  it('rejects a completely empty CSV with a friendly error', async () => {
    await expect(
      inferSchema({ format: 'csv', stream: streamFrom('') }, { limits: DEFAULT_LIMITS }),
    ).rejects.toThrow(/空的/);
  });

  it('rejects duplicate headers instead of merging them', async () => {
    await expect(
      inferSchema({ format: 'csv', stream: streamFrom('a,b,a\n1,2,3\n') }, { limits: DEFAULT_LIMITS }),
    ).rejects.toThrow(/重複或衝突/);
  });

  it('rejects a generated header that collides with a real one', async () => {
    // The blank 2nd column becomes "column_2", colliding with the real "column_2".
    await expect(
      inferSchema({ format: 'csv', stream: streamFrom('column_2,,x\n1,2,3\n') }, { limits: DEFAULT_LIMITS }),
    ).rejects.toThrow(/重複或衝突/);
  });

  it('produces a null-type schema for a header-only CSV', async () => {
    const result = await inferSchema(
      { format: 'csv', stream: streamFrom('a,b,c\n') },
      { limits: DEFAULT_LIMITS },
    );
    expect(result.schema.columns.map((c) => c.name)).toEqual(['a', 'b', 'c']);
    expect(result.schema.rowCount).toBe(0);
    expect(result.schema.columns.every((c) => c.type === 'null')).toBe(true);
  });

  it('rejects a row with more cells than the header (no silent drop)', async () => {
    await expect(
      inferSchema({ format: 'csv', stream: streamFrom('a,b\n1,2,3\n') }, { limits: DEFAULT_LIMITS }),
    ).rejects.toThrow(/欄位數多於標題列/);
  });

  it('pads a row with fewer cells than the header', async () => {
    const result = await inferSchema(
      { format: 'csv', stream: streamFrom('a,b,c\n1,2\n') },
      { limits: DEFAULT_LIMITS },
    );
    expect(result.schema.rowCount).toBe(1);
    expect(result.schema.columns.find((c) => c.name === 'c')?.nullable).toBe(true);
  });

  it('does not crash on an unterminated quote', async () => {
    const result = await inferSchema(
      { format: 'csv', stream: streamFrom('a,b\n"x,2\n') },
      { limits: DEFAULT_LIMITS },
    );
    expect(result.schema).toBeDefined();
  });

  it('aborts streaming when the row limit is exceeded', async () => {
    await expect(
      inferSchema(
        { format: 'csv', stream: streamFrom('a\n1\n2\n3\n4\n') },
        { limits: { ...DEFAULT_LIMITS, maxRows: 2 } },
      ),
    ).rejects.toThrow(/列數超過上限/);
  });
});

describe('NDJSON reader', () => {
  it('parses objects and skips blank lines; tracks presence', async () => {
    const nd = `{"a":1,"b":"x"}\n\n{"a":2}\n`;
    const result = await inferSchema({ format: 'ndjson', stream: streamFrom(nd) }, { limits: DEFAULT_LIMITS });
    expect(result.schema.rowCount).toBe(2);
    expect(result.schema.columns.find((c) => c.name === 'a')?.type).toBe('integer');
    expect(result.schema.columns.find((c) => c.name === 'b')?.presenceRatio).toBe(0.5);
  });

  it('rejects a malformed NDJSON line', async () => {
    await expect(
      inferSchema({ format: 'ndjson', stream: streamFrom('{"a":1}\n{bad}\n') }, { limits: DEFAULT_LIMITS }),
    ).rejects.toThrow(/不是有效的 JSON/);
  });
});

describe('JSON array reader', () => {
  it('parses an array of objects', async () => {
    const result = await inferSchema(
      { format: 'json', text: '[{"a":1},{"a":2,"b":true}]' },
      { limits: DEFAULT_LIMITS },
    );
    expect(result.schema.rowCount).toBe(2);
    expect(result.schema.columns.find((c) => c.name === 'b')?.type).toBe('boolean');
  });

  it('rejects non-array JSON', async () => {
    await expect(
      inferSchema({ format: 'json', text: '{"a":1}' }, { limits: DEFAULT_LIMITS }),
    ).rejects.toThrow(/物件陣列/);
  });

  it('rejects invalid JSON', async () => {
    await expect(
      inferSchema({ format: 'json', text: '{bad' }, { limits: DEFAULT_LIMITS }),
    ).rejects.toThrow(/有效的 JSON/);
  });

  it('rejects a non-object array element', async () => {
    await expect(
      inferSchema({ format: 'json', text: '[{"a":1}, 5]' }, { limits: DEFAULT_LIMITS }),
    ).rejects.toThrow(/JSON 物件/);
  });
});
