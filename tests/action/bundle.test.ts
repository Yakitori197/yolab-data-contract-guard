import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const BUNDLE = 'dist/index.cjs';

interface BundleRun {
  status: number;
  output: string;
  report: { summary?: { breaking?: number; total?: number }; findings?: Array<{ code: string }> } | null;
}

function runBundle(inputs: Record<string, string>): BundleRun {
  const tmp = mkdtempSync(join(tmpdir(), 'dcg-bundle-'));
  const outFile = join(tmp, 'output.txt');
  writeFileSync(outFile, '');

  const env: NodeJS.ProcessEnv = { ...process.env, GITHUB_OUTPUT: outFile, RUNNER_TEMP: tmp };
  delete env.GITHUB_STEP_SUMMARY;
  for (const [key, value] of Object.entries(inputs)) {
    env[`INPUT_${key.replace(/ /g, '_').toUpperCase()}`] = value;
  }

  const result = spawnSync(process.execPath, [BUNDLE], { env, encoding: 'utf8', timeout: 30000 });
  let report: BundleRun['report'] = null;
  try {
    report = JSON.parse(readFileSync(join(tmp, 'yolab-data-contract-report.json'), 'utf8'));
  } catch {
    // No report file written (e.g. an early failure) — leave report as null.
  }
  return { status: result.status ?? 1, output: readFileSync(outFile, 'utf8'), report };
}

describe('bundled Action (dist/index.cjs) smoke', () => {
  beforeAll(() => {
    const build = spawnSync(process.execPath, ['scripts/build-action.mjs'], {
      encoding: 'utf8',
      timeout: 120000,
    });
    if (build.status !== 0) throw new Error(`failed to build action bundle: ${build.stderr}`);
  }, 130000);

  it('passes for conforming data (exit 0)', () => {
    const run = runBundle({
      paths: 'examples/basic/orders.csv',
      contract: 'examples/basic/orders.contract.yml',
      'report-format': 'json',
    });
    expect(run.status).toBe(0);
    expect(run.output).toContain('pass');
  });

  it('fails for breaking data (exit 1)', () => {
    const run = runBundle({
      paths: 'examples/basic/orders-breaking.csv',
      contract: 'examples/basic/orders.contract.yml',
      'report-format': 'json',
    });
    expect(run.status).toBe(1);
    expect(run.output).toContain('fail');
  });

  it('no-match fails with a consistent breaking report (exit 1)', () => {
    const run = runBundle({
      paths: 'examples/basic/none-here-*.csv',
      contract: 'examples/basic/orders.contract.yml',
      'report-format': 'json',
    });
    expect(run.status).toBe(1);
    expect(run.output).toContain('fail');
    expect(run.report?.summary).toMatchObject({ breaking: 1, total: 1 });
    expect(run.report?.findings?.map((f) => f.code)).toContain('action.noFilesMatched');
  });
});
