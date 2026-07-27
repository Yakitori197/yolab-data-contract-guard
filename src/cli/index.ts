#!/usr/bin/env node
/**
 * CLI binary entry point. Thin adapter: compute color, call `runCli`, write the
 * captured stdout/stderr and exit with the returned code.
 */
import { runCli } from './run.js';

function computeColor(argv: readonly string[]): boolean {
  if (argv.includes('--no-color')) return false;
  if (process.env.NO_COLOR !== undefined) return false;
  return process.stdout.isTTY === true;
}

const argv = process.argv.slice(2);

try {
  const result = await runCli(argv, { color: computeColor(argv) });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.exitCode);
} catch {
  process.stderr.write('發生內部錯誤。\n');
  process.exit(2);
}
