import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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

  it('treats a # inside a line as part of the pattern, not a comment', async () => {
    // Inline comments are not stripped; the documented examples keep comments on their own lines.
    expect(parsePathsInput('!data/archive/**  # note', 'linux').exclude).toEqual(['data/archive/**  # note']);
  });

  it('resolves ./ and .. segments', async () => {
    expect(rel(await findDataFiles('./data/a.csv', root))).toEqual(['data/a.csv']);
    expect(rel(await findDataFiles('data/archive/../b.csv', root))).toEqual(['data/b.csv']);
  });
});

describe('findDataFiles with symbolic links and unusual folder names', () => {
  let root: string;
  // Directory junctions need no extra privileges on Windows.
  const linkDir = (target: string, path: string) => symlinkSync(target, path, process.platform === 'win32' ? 'junction' : 'dir');

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'dcg-[raw] (2024)-'));
    mkdirSync(join(root, 'data'), { recursive: true });
    mkdirSync(join(root, 'elsewhere', 'deep'), { recursive: true });
    writeFileSync(join(root, 'data', 'local.csv'), 'id\n1\n');
    writeFileSync(join(root, 'elsewhere', 'deep', 'linked.csv'), 'id\n1\n');
    linkDir(join(root, 'elsewhere'), join(root, 'data', 'linked'));
    // A link back to an ancestor must not loop forever.
    linkDir(join(root, 'data'), join(root, 'data', 'loop'));
  });

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const rel = (files: string[]) => files.map((f) => f.slice(root.length + 1).replace(/\\/g, '/'));

  it('descends into symlinked directories (no silent false green) and stops at cycles', async () => {
    const files = rel(await findDataFiles('data/**/*.csv', root));
    expect(files).toContain('data/local.csv');
    expect(files).toContain('data/linked/deep/linked.csv');
    expect(files.length).toBeLessThan(10);
  });

  it('matches folder names containing glob characters literally', async () => {
    expect(rel(await findDataFiles('data/*.csv', root))).toEqual(['data/local.csv']);
  });

  it('applies exclusions to files reached through links', async () => {
    const files = rel(await findDataFiles('data/**/*.csv\n!data/linked/**', root));
    expect(files).toContain('data/local.csv');
    expect(files.some((f) => f.startsWith('data/linked/'))).toBe(false);
  });
});
