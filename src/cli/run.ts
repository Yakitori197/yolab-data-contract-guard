/**
 * CLI orchestration. `runCli` returns the exit code plus captured stdout/stderr
 * so it can be tested without spawning a process. stdout carries results only;
 * stderr carries errors. JSON output is never mixed with prose or color.
 */
import { writeFile } from 'node:fs/promises';
import { isAbsolute } from 'node:path';

import {
  analyzeCheck,
  analyzeDiff,
  analyzeInit,
  basename,
  ConfigError,
  findDataset,
  GuardError,
  inferSchema,
  InputError,
  parseContract,
  renderJson,
  renderMarkdown,
  renderText,
  sanitizeLabel,
  shouldFail,
  type CellType,
  type ColumnSchema,
  type Contract,
  type DataFormat,
  type DataSource,
  type DatasetContract,
  type InferredSchema,
  type Report,
} from '../core/index.js';
import { detectFormat, openDataSource, readContractText } from '../io/source.js';
import { parseCliArgs, type CliOptions } from './args.js';
import { HELP_TEXT, readPackageVersion } from './meta.js';

export interface CliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface RunOptions {
  color?: boolean;
  now?: string;
}

const CELL_TYPES: ReadonlySet<string> = new Set([
  'null',
  'boolean',
  'integer',
  'number',
  'string',
  'date',
  'datetime',
  'object',
  'array',
  'mixed',
]);

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function renderReport(report: Report, options: CliOptions, color: boolean): string {
  if (options.outputFormat === 'json') return `${renderJson(report)}\n`;
  if (options.outputFormat === 'markdown') return renderMarkdown(report);
  return renderText(report, { color });
}

function resultOutput(report: Report, options: CliOptions, color: boolean, failed: boolean): string {
  if (options.quiet && !failed) return '';
  return renderReport(report, options, color);
}

function selectDataset(contract: Contract, name: string | undefined): DatasetContract {
  if (name !== undefined) {
    const found = findDataset(contract, name);
    if (!found) throw new ConfigError(`contract 中找不到 dataset：${sanitizeLabel(name)}。`);
    return found;
  }
  if (contract.datasets.length === 1) {
    const first = contract.datasets[0];
    if (first) return first;
  }
  throw new ConfigError('contract 含多個 dataset，請以 --dataset 指定其中一個。');
}

function deriveDatasetName(path: string): string {
  const base = basename(path).replace(/\.[^.]+$/, '');
  return sanitizeLabel(base) || 'dataset';
}

async function handleInit(
  operands: string[],
  options: CliOptions,
  now: string,
): Promise<CliResult> {
  const dataPath = operands[0];
  if (!dataPath) throw new ConfigError('init 需要資料檔路徑。用法：init <data>');
  const format = detectFormat(dataPath, options.inputFormat);
  const source = await openDataSource(dataPath, format, options.limits);
  const scan = await inferSchema(source, { limits: options.limits });

  const datasetName = options.dataset ?? deriveDatasetName(dataPath);
  const referencePath = isAbsolute(dataPath) ? basename(dataPath) : dataPath;
  const { contractYaml } = analyzeInit(scan, { datasetName, format, path: referencePath }, now);

  if (options.out !== undefined) {
    try {
      await writeFile(options.out, contractYaml, { flag: 'wx', encoding: 'utf8' });
    } catch {
      throw new InputError('無法寫入輸出檔（檔案可能已存在，本工具不會覆寫）。');
    }
    return { exitCode: 0, stdout: '', stderr: `已寫入 contract：${basename(options.out)}\n` };
  }
  return { exitCode: 0, stdout: contractYaml.endsWith('\n') ? contractYaml : `${contractYaml}\n`, stderr: '' };
}

async function handleCheck(
  operands: string[],
  options: CliOptions,
  now: string,
  color: boolean,
): Promise<CliResult> {
  const dataPath = operands[0];
  if (!dataPath) throw new ConfigError('check 需要資料檔路徑。用法：check <data> --contract <file>');
  if (options.contract === undefined) throw new ConfigError('check 需要 --contract <file>。');

  const contract = parseContract(await readContractText(options.contract), basename(options.contract));
  const dataset = selectDataset(contract, options.dataset);
  const format = detectFormat(dataPath, options.inputFormat ?? dataset.format);
  const source = await openDataSource(dataPath, format, options.limits);
  const scan = await inferSchema(source, { limits: options.limits, contract: dataset });
  const report = analyzeCheck(scan, dataset, now);
  const failed = shouldFail(report.summary, options.failOn);
  return { exitCode: failed ? 1 : 0, stdout: resultOutput(report, options, color, failed), stderr: '' };
}

async function handleDiff(
  operands: string[],
  options: CliOptions,
  now: string,
  color: boolean,
): Promise<CliResult> {
  const basePath = operands[0];
  const currentPath = operands[1];
  if (!basePath || !currentPath) {
    throw new ConfigError('diff 需要兩個路徑。用法：diff <baseline> <current>');
  }

  let datasetName: string | undefined;
  let enforceColumnOrder: boolean | undefined;
  let rowCountDriftThreshold: number | undefined;
  if (options.contract !== undefined) {
    const contract = parseContract(await readContractText(options.contract), basename(options.contract));
    const dataset = selectDataset(contract, options.dataset);
    datasetName = dataset.name;
    enforceColumnOrder = dataset.enforceColumnOrder;
    rowCountDriftThreshold = dataset.rowCountDriftThreshold;
  }

  const baseline = await loadSchemaForDiff(basePath, options);
  const current = await loadSchemaForDiff(currentPath, options);
  const report = analyzeDiff(
    baseline,
    current,
    { datasetName, enforceColumnOrder, rowCountDriftThreshold },
    now,
  );
  const failed = shouldFail(report.summary, options.failOn);
  return { exitCode: failed ? 1 : 0, stdout: resultOutput(report, options, color, failed), stderr: '' };
}

async function loadSchemaForDiff(path: string, options: CliOptions): Promise<InferredSchema> {
  const explicit = options.inputFormat;
  if (explicit === undefined && path.toLowerCase().endsWith('.json')) {
    const source = await openDataSource(path, 'json', options.limits);
    const text = source.format === 'json' ? source.text : '';
    let parsed: unknown;
    try {
      parsed = JSON.parse(stripBom(text));
    } catch {
      throw new InputError('JSON 檔案不是有效的 JSON。');
    }
    if (isSnapshot(parsed)) return coerceSnapshot(parsed);
    const dataSource: DataSource = { format: 'json', text };
    return (await inferSchema(dataSource, { limits: options.limits })).schema;
  }
  const format = detectFormat(path, explicit);
  const source = await openDataSource(path, format, options.limits);
  return (await inferSchema(source, { limits: options.limits })).schema;
}

function isSnapshot(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Array.isArray((value as { columns?: unknown }).columns)
  );
}

function toNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function coerceSnapshot(obj: Record<string, unknown>): InferredSchema {
  const rawColumns = obj.columns;
  if (!Array.isArray(rawColumns)) throw new InputError('schema snapshot 缺少 columns 陣列。');
  const columns: ColumnSchema[] = rawColumns.map((raw, i) => {
    const c = (raw ?? {}) as Record<string, unknown>;
    const typeValue = typeof c.type === 'string' && CELL_TYPES.has(c.type) ? (c.type as CellType) : 'string';
    return {
      name: typeof c.name === 'string' ? c.name : `column_${i + 1}`,
      index: toNumber(c.index, i),
      type: typeValue,
      nullable: c.nullable === true,
      presenceRatio: toNumber(c.presenceRatio, 1),
      nullRatio: toNumber(c.nullRatio, 0),
      uniqueRatio: toNumber(c.uniqueRatio, 0),
      uniqueRatioApprox: c.uniqueRatioApprox === true,
      typeBreakdown: {},
    };
  });
  const format =
    typeof obj.format === 'string' && (obj.format === 'csv' || obj.format === 'json' || obj.format === 'ndjson')
      ? (obj.format as DataFormat)
      : 'json';
  const rowCount = toNumber(obj.rowCount, 0);
  return { format, columns, columnCount: columns.length, rowCount, sampledRows: toNumber(obj.sampledRows, rowCount) };
}

function toErrorResult(err: unknown): CliResult {
  if (err instanceof GuardError) {
    const location = err.location ? ` (${err.location})` : '';
    return { exitCode: 2, stdout: '', stderr: `錯誤：${err.message}${location}\n` };
  }
  return { exitCode: 2, stdout: '', stderr: '發生內部錯誤。\n' };
}

export async function runCli(argv: readonly string[], runOptions: RunOptions = {}): Promise<CliResult> {
  const now = runOptions.now ?? new Date().toISOString();
  const color = runOptions.color ?? false;

  let parsed;
  try {
    parsed = parseCliArgs(argv);
  } catch (err) {
    return toErrorResult(err);
  }

  try {
    switch (parsed.command) {
      case 'help':
        return { exitCode: 0, stdout: HELP_TEXT, stderr: '' };
      case 'version':
        return { exitCode: 0, stdout: `${readPackageVersion()}\n`, stderr: '' };
      case 'init':
        return await handleInit(parsed.operands, parsed.options, now);
      case 'check':
        return await handleCheck(parsed.operands, parsed.options, now, color);
      case 'diff':
        return await handleDiff(parsed.operands, parsed.options, now, color);
      default:
        return {
          exitCode: 2,
          stdout: '',
          stderr: `未知的指令：${sanitizeLabel(parsed.command)}。用 "help" 查看可用指令。\n`,
        };
    }
  } catch (err) {
    return toErrorResult(err);
  }
}
