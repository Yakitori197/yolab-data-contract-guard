/**
 * CLI argument parsing built on Node's built-in `util.parseArgs` (no extra
 * dependency). Pure: takes an argv array and returns a validated structure —
 * it does not read process, env or the clock.
 */
import { parseArgs } from 'node:util';

import { ConfigError, sanitizeLabel, type FailOn, type ResourceLimits } from '../core/index.js';
import { resolveLimits } from '../io/limitsInput.js';

export type OutputFormat = 'text' | 'markdown' | 'json';

export interface CliOptions {
  contract: string | undefined;
  dataset: string | undefined;
  outputFormat: OutputFormat;
  inputFormat: string | undefined;
  failOn: FailOn;
  limits: ResourceLimits;
  out: string | undefined;
  quiet: boolean;
  noColor: boolean;
}

export interface ParsedCli {
  command: string;
  operands: string[];
  options: CliOptions;
}

function validateOutputFormat(value: string | undefined): OutputFormat {
  if (value === undefined) return 'text';
  if (value === 'text' || value === 'markdown' || value === 'json') return value;
  throw new ConfigError(`--format 只能是 text | markdown | json（收到：${sanitizeLabel(value)}）。`);
}

function validateFailOn(value: string | undefined): FailOn {
  if (value === undefined) return 'breaking';
  if (value === 'breaking' || value === 'warning' || value === 'never') return value;
  throw new ConfigError(`--fail-on 只能是 breaking | warning | never（收到：${sanitizeLabel(value)}）。`);
}

export function parseCliArgs(argv: readonly string[]): ParsedCli {
  let parsed;
  try {
    parsed = parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        contract: { type: 'string' },
        dataset: { type: 'string' },
        format: { type: 'string' },
        'input-format': { type: 'string' },
        'fail-on': { type: 'string' },
        'max-rows': { type: 'string' },
        'max-file-size': { type: 'string' },
        out: { type: 'string' },
        quiet: { type: 'boolean', default: false },
        'no-color': { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
        version: { type: 'boolean', short: 'v', default: false },
      },
    });
  } catch (err) {
    const message = err instanceof Error ? sanitizeLabel(err.message) : '參數解析失敗。';
    throw new ConfigError(`參數錯誤：${message}`);
  }

  const values = parsed.values;
  const positionals = parsed.positionals;

  let command = positionals[0] ?? 'help';
  if (values.version === true) command = 'version';
  else if (values.help === true) command = 'help';

  return {
    command,
    operands: positionals.slice(1),
    options: {
      contract: values.contract,
      dataset: values.dataset,
      outputFormat: validateOutputFormat(values.format),
      inputFormat: values['input-format'],
      failOn: validateFailOn(values['fail-on']),
      limits: resolveLimits(values['max-rows'], values['max-file-size']),
      out: values.out,
      quiet: values.quiet === true,
      noColor: values['no-color'] === true,
    },
  };
}
