/**
 * CLI metadata: version (read from package.json) and help text.
 */
import { readFileSync } from 'node:fs';

export function readPackageVersion(): string {
  try {
    const url = new URL('../../package.json', import.meta.url);
    const pkg = JSON.parse(readFileSync(url, 'utf8')) as { version?: unknown };
    return typeof pkg.version === 'string' ? pkg.version : '0.0.0';
  } catch {
    return '0.0.0';
  }
}

export const HELP_TEXT = `YoLab Data Contract Guard — detect schema drift in CSV / JSON / NDJSON.

Usage:
  yolab-data-contract <command> [options]

Commands:
  init  <data>                 Infer a starter contract from a data file (no raw values).
  check <data> --contract <f>  Validate data against a contract.
  diff  <baseline> <current>   Compare two data files or schema snapshots.
  version                      Print the version.
  help                         Print this help.

Options:
  --contract <path>            Contract YAML file (required for check).
  --dataset <name>             Dataset name inside the contract.
  --format <text|markdown|json>  Output format (default: text).
  --input-format <csv|json|ndjson>  Override data format detection.
  --fail-on <breaking|warning|never>  Exit-code policy (default: breaking).
  --max-rows <n>               Maximum rows to scan.
  --max-file-size <n|10mb>     Maximum input file size.
  --out <path>                 Write init output to a file (must not exist).
  --quiet                      Suppress output on success.
  --no-color                   Disable ANSI colors.
  -h, --help                   Show help.
  -v, --version                Show version.

Exit codes:
  0  passed, no breaking change
  1  breaking change or policy violation detected
  2  configuration, input or internal error

Privacy: files are read locally, no data is uploaded, no network calls are made,
and reports never contain raw data values or absolute local paths.
`;
