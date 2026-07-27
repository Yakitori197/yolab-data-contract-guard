import { describe, expect, it } from 'vitest';
import { runCli } from '../../src/cli/run.js';

const CONTRACT = 'examples/basic/orders.contract.yml';
const GOOD = 'examples/basic/orders.csv';
const BAD = 'examples/basic/orders-breaking.csv';
const NOW = '2026-07-25T00:00:00.000Z';

describe('CLI end-to-end (examples)', () => {
  it('check passes on conforming data (exit 0)', async () => {
    const r = await runCli(['check', GOOD, '--contract', CONTRACT, '--format', 'json'], { now: NOW });
    expect(r.exitCode).toBe(0);
    const report = JSON.parse(r.stdout) as { summary: { breaking: number } };
    expect(report.summary.breaking).toBe(0);
  });

  it('check fails on breaking violations (exit 1) and leaks no raw values', async () => {
    const r = await runCli(['check', BAD, '--contract', CONTRACT, '--format', 'json'], { now: NOW });
    expect(r.exitCode).toBe(1);
    const report = JSON.parse(r.stdout) as { summary: { breaking: number } };
    expect(report.summary.breaking).toBeGreaterThan(0);
    for (const raw of ['refunded', 'SUMMER', 'SPRING', 'BAD-1']) {
      expect(r.stdout).not.toContain(raw);
    }
  });

  it('never leaks absolute local paths', async () => {
    const r = await runCli(['check', GOOD, '--contract', CONTRACT, '--format', 'json'], { now: NOW });
    expect(r.stdout).not.toContain(process.cwd());
    expect(r.stdout).not.toMatch(/[A-Za-z]:\\/);
  });

  it('init emits a contract with no raw data values', async () => {
    const r = await runCli(['init', GOOD], { now: NOW });
    expect(r.exitCode).toBe(0);
    expect(r.stdout).toContain('version: 1');
    expect(r.stdout).not.toContain('ORD-000001');
  });

  it('diff of a file against itself finds no drift (exit 0)', async () => {
    const r = await runCli(['diff', GOOD, GOOD], { now: NOW });
    expect(r.exitCode).toBe(0);
  });

  it('reports a friendly error (exit 2) for a missing file', async () => {
    const r = await runCli(['check', 'does-not-exist.csv', '--contract', CONTRACT], { now: NOW });
    expect(r.exitCode).toBe(2);
    expect(r.stderr).toContain('錯誤');
    expect(r.stdout).toBe('');
  });

  it('quiet suppresses output on success', async () => {
    const r = await runCli(['check', GOOD, '--contract', CONTRACT, '--quiet'], { now: NOW });
    expect(r.exitCode).toBe(0);
    expect(r.stdout).toBe('');
  });

  it('markdown output renders a table', async () => {
    const r = await runCli(['check', BAD, '--contract', CONTRACT, '--format', 'markdown'], { now: NOW });
    expect(r.stdout).toContain('| Severity |');
  });

  it('help and version work', async () => {
    expect((await runCli(['help'])).exitCode).toBe(0);
    const v = await runCli(['version']);
    expect(v.stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
