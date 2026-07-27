import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  normalizeFailOn,
  normalizeReportFormat,
  resolveDataset,
  runAction,
  workspaceRelative,
} from '../../src/action/run.js';
import type { Contract } from '../../src/shared/types.js';

/** Extract a value written by @actions/core setOutput (handles the `name<<DELIM` heredoc form and CRLF). */
function outputValue(raw: string, name: string): string {
  const content = raw.replace(/\r\n/g, '\n');
  const match = new RegExp(`(?:^|\\n)${name}<<(\\S+)\\n([\\s\\S]*?)\\n\\1(?:\\n|$)`).exec(content);
  return match?.[2] ?? '';
}

const multiDataset: Contract = {
  version: 1,
  datasets: [
    { name: 'orders', format: 'csv', path: 'data/orders.csv', columns: [{ name: 'id' }] },
    { name: 'items', format: 'csv', path: 'archive/orders.csv', columns: [{ name: 'id' }] },
  ],
};

describe('action helpers', () => {
  it('normalizes fail-on / report-format and throws on invalid values', () => {
    expect(normalizeFailOn('')).toBe('breaking');
    expect(normalizeFailOn('warning')).toBe('warning');
    expect(() => normalizeFailOn('always')).toThrow();
    expect(normalizeReportFormat('')).toBe('markdown');
    expect(normalizeReportFormat('json')).toBe('json');
    expect(() => normalizeReportFormat('xml')).toThrow();
  });

  it('computes workspace-relative paths without leaking absolute paths', () => {
    expect(workspaceRelative('/work/data/orders.csv', '/work')).toBe('data/orders.csv');
    expect(workspaceRelative('/other/orders.csv', '/work')).toBe('orders.csv');
  });

  it('resolves a dataset by exact path, and reports none / ambiguous', () => {
    // Exact path match wins over the basename clash between the two datasets.
    expect(resolveDataset(multiDataset, 'data/orders.csv')).toEqual({
      kind: 'matched',
      dataset: multiDataset.datasets[0],
    });
    // Only a basename clash, no exact path -> ambiguous (two datasets, same basename).
    expect(resolveDataset(multiDataset, 'elsewhere/orders.csv').kind).toBe('ambiguous');
    // Nothing matches.
    expect(resolveDataset(multiDataset, 'data/unknown.csv').kind).toBe('none');
  });
});

describe('runAction integration', () => {
  const inputKeys = ['paths', 'contract', 'report-format', 'fail-on', 'allow-empty'];
  const envKey = (name: string) => `INPUT_${name.replace(/ /g, '_').toUpperCase()}`;
  let tmp: string;

  function setInputs(map: Record<string, string>): void {
    for (const [k, v] of Object.entries(map)) process.env[envKey(k)] = v;
  }

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'dcg-'));
    process.exitCode = 0;
    writeFileSync(join(tmp, 'output.txt'), '');
    process.env.GITHUB_OUTPUT = join(tmp, 'output.txt');
    process.env.RUNNER_TEMP = tmp;
  });

  afterEach(() => {
    for (const k of inputKeys) delete process.env[envKey(k)];
    delete process.env.GITHUB_OUTPUT;
    delete process.env.RUNNER_TEMP;
    process.exitCode = 0;
  });

  const readOutput = (): string => readFileSync(process.env.GITHUB_OUTPUT as string, 'utf8');

  it('passes for conforming data', async () => {
    setInputs({ paths: 'examples/basic/orders.csv', contract: 'examples/basic/orders.contract.yml', 'report-format': 'json' });
    await runAction();
    expect(readOutput()).toContain('pass');
    expect(process.exitCode).toBe(0);
  });

  it('fails for breaking data', async () => {
    setInputs({ paths: 'examples/basic/orders-breaking.csv', contract: 'examples/basic/orders.contract.yml', 'report-format': 'json' });
    await runAction();
    expect(readOutput()).toContain('fail');
    expect(process.exitCode).toBe(1);
  });

  it('no-match (allow-empty=false) fails with a fully consistent report', async () => {
    setInputs({
      paths: 'examples/basic/does-not-exist-*.csv',
      contract: 'examples/basic/orders.contract.yml',
      'report-format': 'json',
    });
    await runAction();
    expect(process.exitCode).toBe(1);

    const output = readOutput();
    expect(output).toContain('status');
    expect(output).toContain('fail');
    expect(output).toContain('breaking-count');

    const report = JSON.parse(
      readFileSync(join(tmp, 'yolab-data-contract-report.json'), 'utf8'),
    ) as { summary: { breaking: number; total: number }; findings: Array<{ code: string }> };
    expect(report.summary).toMatchObject({ breaking: 1, total: 1 });
    expect(report.findings.map((f) => f.code)).toContain('action.noFilesMatched');
  });

  it('no-match with allow-empty=true passes with a consistent report', async () => {
    setInputs({
      paths: 'examples/basic/does-not-exist-*.csv',
      contract: 'examples/basic/orders.contract.yml',
      'report-format': 'json',
      'allow-empty': 'true',
    });
    await runAction();
    expect(process.exitCode).toBe(0);
    expect(readOutput()).toContain('pass');

    const report = JSON.parse(
      readFileSync(join(tmp, 'yolab-data-contract-report.json'), 'utf8'),
    ) as { summary: { breaking: number; total: number } };
    expect(report.summary).toMatchObject({ breaking: 0, total: 0 });
  });

  it('emits a breaking finding when a file matches no dataset', async () => {
    setInputs({ paths: 'examples/basic/orders.csv', contract: 'fixtures/multi.contract.yml' });
    await runAction();
    expect(process.exitCode).toBe(1);
  });

  it('fails on an invalid fail-on input', async () => {
    setInputs({ paths: 'examples/basic/orders.csv', contract: 'examples/basic/orders.contract.yml', 'fail-on': 'always' });
    await runAction();
    expect(process.exitCode).toBe(1);
  });

  it('writes the report under RUNNER_TEMP when it is set', async () => {
    // beforeEach sets RUNNER_TEMP = tmp (a fresh mkdtemp dir).
    setInputs({ paths: 'examples/basic/orders.csv', contract: 'examples/basic/orders.contract.yml', 'report-format': 'json' });
    await runAction();
    const reportPath = outputValue(readOutput(), 'report-path');
    expect(reportPath.startsWith(tmp)).toBe(true);
    expect(existsSync(reportPath)).toBe(true);
  });

  it('writes the report to the OS temp dir (never the repo) when RUNNER_TEMP is unset', async () => {
    delete process.env.RUNNER_TEMP;
    setInputs({ paths: 'examples/basic/orders.csv', contract: 'examples/basic/orders.contract.yml', 'report-format': 'json' });
    await runAction();
    const reportPath = outputValue(readOutput(), 'report-path');
    expect(reportPath).not.toBe('');
    // In the OS temp dir, and NOT inside the repo working directory.
    expect(reportPath.startsWith(tmpdir())).toBe(true);
    expect(reportPath.startsWith(process.cwd())).toBe(false);
    expect(existsSync(reportPath)).toBe(true);
    rmSync(reportPath, { force: true }); // remove only this test's own temp output
  });
});
