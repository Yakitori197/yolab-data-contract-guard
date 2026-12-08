import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { findDataFiles, parsePathsInput } from '../../src/action/findFiles.js';

describe('parsePathsInput', () => {
  it('splits lines, skips blanks and comments, and separates exclusions', () => {
    const input = '\n  data/**/*.csv  \r\n# a comment\n!data/archive/**\n\n data/*.json\n!\n';
    expect(parsePathsInput(input, 'linux')).toEqual({
      include: ['data/**/*.csv', 'data/*.json'],
      exclude: ['data/archive/**'],
    });
  });

  it('treats backslash as a separator only on Windows', () => {
    expect(parsePathsInput('data\\*.csv', 'win32').include).toEqual(['data/*.csv']);
    expect(parsePathsInput('data\\*.csv', 'linux').include).toEqual(['data\\*.csv']);
  });
});

describe('findDataFiles', () => {
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'dcg-find-'));
    mkdirSync(join(root, 'data', 'archive'), { recursive: true });
    mkdirSync(join(root, 'data', 'looks-like.csv'));
    mkdirSync(join(root, '.hidden'));
    for (const file of ['data/b.csv', 'data/a.csv', 'data/archive/old.csv', 'data/x.json', 'data/.dot.csv', '.hidden/h.csv']) {
      writeFileSync(join(root, file), 'id\n1\n');
    }
  });

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const rel = (files: string[]) => files.map((f) => f.slice(root.length + 1).replace(/\\/g, '/'));

  it('returns sorted absolute paths of regular files only (no directories)', async () => {
    const files = await findDataFiles('data/*.csv', root);
    expect(files.every((f) => f.startsWith(root))).toBe(true);
    expect(rel(files)).toEqual(['data/a.csv', 'data/b.csv']);
  });

  it('supports multiple patterns, de-duplicates overlaps, and applies ! exclusions', async () => {
    const files = await findDataFiles('data/**/*.csv\ndata/a.csv\ndata/*.json\n!data/archive/**', root);
    expect(rel(files)).toEqual(['data/a.csv', 'data/b.csv', 'data/x.json']);
  });

  it('does not match dot-names through wildcards, but does when named explicitly', async () => {
    expect(rel(await findDataFiles('**/*.csv', root))).not.toContain('.hidden/h.csv');
    expect(rel(await findDataFiles('.hidden/*.csv', root))).toEqual(['.hidden/h.csv']);
  });

  it('returns nothing for no matches, only exclusions, or only comments', async () => {
    expect(await findDataFiles('data/none-*.csv', root)).toEqual([]);
    expect(await findDataFiles('!data/**', root)).toEqual([]);
    expect(await findDataFiles('# nothing here\n', root)).toEqual([]);
  });
});
