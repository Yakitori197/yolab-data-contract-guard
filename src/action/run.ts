/**
 * GitHub Action logic, separated from the bundle entry point so it can be
 * imported and tested with controlled inputs/outputs.
 *
 * Fail-safe by design: an empty glob, an unmatched or ambiguous dataset, and an
 * invalid policy input all FAIL rather than silently pass ("no false green").
 */
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import * as core from '@actions/core';
import * as glob from '@actions/glob';

import {
  analyzeCheck,
  basename,
  buildReport,
  ConfigError,
  createFinding,
  GuardError,
  inferSchema,
  parseContract,
  renderJson,
  renderMarkdown,
  renderText,
  sanitizeLabel,
  shouldFail,
  type Contract,
  type DatasetContract,
  type FailOn,
  type Finding,
  type Report,
} from '../core/index.js';
import { resolveLimits } from '../io/limitsInput.js';
import { detectFormat, openDataSource, readContractText } from '../io/source.js';

export type ReportFormat = 'text' | 'markdown' | 'json';

export function normalizeFailOn(value: string): FailOn {
  if (value === '') return 'breaking';
  if (value === 'warning' || value === 'never' || value === 'breaking') return value;
  throw new ConfigError(`fail-on 只能是 breaking | warning | never（收到：${sanitizeLabel(value)}）。`);
}

export function normalizeReportFormat(value: string): ReportFormat {
  if (value === '') return 'markdown';
  if (value === 'text' || value === 'json' || value === 'markdown') return value;
  throw new ConfigError(`report-format 只能是 markdown | json | text（收到：${sanitizeLabel(value)}）。`);
}

export function workspaceRelative(file: string, workspace: string | undefined): string {
  if (workspace && file.startsWith(workspace)) {
    return file.slice(workspace.length).replace(/^[/\\]+/, '');
  }
  return basename(file);
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
}

export type DatasetMatch =
  | { kind: 'matched'; dataset: DatasetContract }
  | { kind: 'ambiguous' }
  | { kind: 'none' };

/**
 * Resolve which contract dataset a file belongs to. Exact workspace-relative
 * path match wins; name / basename is only an *unambiguous* fallback. Multiple
 * matches (or none) are surfaced explicitly so the caller can fail instead of
 * silently skipping.
 */
export function resolveDataset(contract: Contract, relativePath: string): DatasetMatch {
  const datasets = contract.datasets;
  if (datasets.length === 1 && datasets[0]) return { kind: 'matched', dataset: datasets[0] };

  const norm = normalizePath(relativePath);
  const byPath = datasets.filter((d) => d.path !== undefined && normalizePath(d.path) === norm);
  if (byPath.length === 1 && byPath[0]) return { kind: 'matched', dataset: byPath[0] };
  if (byPath.length > 1) return { kind: 'ambiguous' };

  const base = basename(relativePath);
  const stem = base.replace(/\.[^.]+$/, '');
  const byName = datasets.filter(
    (d) => d.name === stem || (d.path !== undefined && basename(d.path) === base),
  );
  if (byName.length === 1 && byName[0]) return { kind: 'matched', dataset: byName[0] };
  if (byName.length > 1) return { kind: 'ambiguous' };

  return { kind: 'none' };
}

function emitAnnotation(finding: Finding, file?: string): void {
  const title = `[${finding.code}] ${finding.location.column ?? finding.location.dataset ?? ''}`.trim();
  const properties: { title: string; file?: string } = { title };
  if (file) properties.file = file;
  if (finding.severity === 'breaking') core.error(finding.message, properties);
  else if (finding.severity === 'warning') core.warning(finding.message, properties);
  else core.notice(finding.message, properties);
}

function renderReport(report: Report, format: ReportFormat): string {
  if (format === 'json') return renderJson(report);
  if (format === 'text') return renderText(report, { color: false });
  return renderMarkdown(report);
}

async function writeReportFile(report: Report, format: ReportFormat): Promise<string> {
  // On GitHub Actions RUNNER_TEMP is always set — prefer it. When the bundle is
  // run locally (e.g. for testing) it is not; fall back to the OS temp dir rather
  // than the current working directory, so a report file is never dropped into
  // the user's repository.
  const runnerTemp = process.env.RUNNER_TEMP;
  const dir = runnerTemp && runnerTemp.length > 0 ? runnerTemp : tmpdir();
  const ext = format === 'json' ? 'json' : format === 'markdown' ? 'md' : 'txt';
  const path = join(dir, `yolab-data-contract-report.${ext}`);
  await writeFile(path, renderReport(report, format), 'utf8');
  return path;
}

async function emitOutputs(report: Report, format: ReportFormat, failed: boolean): Promise<void> {
  core.setOutput('status', failed ? 'fail' : 'pass');
  core.setOutput('breaking-count', String(report.summary.breaking));
  core.setOutput('warning-count', String(report.summary.warning));
  core.setOutput('report-path', await writeReportFile(report, format));
  if (process.env.GITHUB_STEP_SUMMARY) {
    await core.summary.addRaw(renderMarkdown(report)).write();
  }
}

export async function runAction(): Promise<void> {
  try {
    const paths = core.getInput('paths', { required: true });
    const contractPath = core.getInput('contract', { required: true });
    const failOn = normalizeFailOn(core.getInput('fail-on'));
    const reportFormat = normalizeReportFormat(core.getInput('report-format'));
    const allowEmpty = core.getInput('allow-empty').toLowerCase() === 'true';
    const limits = resolveLimits(core.getInput('max-rows'), core.getInput('max-file-size'));
    const now = new Date().toISOString();
    const workspace = process.env.GITHUB_WORKSPACE;

    const contract = parseContract(await readContractText(contractPath), basename(contractPath));
    const globber = await glob.create(paths, { matchDirectories: false });
    const files = await globber.glob();

    if (files.length === 0) {
      if (allowEmpty) {
        core.warning('沒有比對到任何檔案，但 allow-empty=true，視為通過。');
        const report = buildReport({ command: 'check', findings: [], generatedAt: now });
        await emitOutputs(report, reportFormat, false);
        return;
      }
      // allow-empty=false: an empty match is itself a breaking failure. Emit a
      // real finding so status / breaking-count / summary / findings all agree.
      const finding = createFinding({
        code: 'action.noFilesMatched',
        severity: 'breaking',
        category: 'input',
        message: '沒有比對到任何符合 paths 的檔案（allow-empty=false）。',
        location: {},
      });
      emitAnnotation(finding);
      const report = buildReport({ command: 'check', findings: [finding], generatedAt: now });
      await emitOutputs(report, reportFormat, true);
      core.setFailed(finding.message);
      return;
    }

    const allFindings: Finding[] = [];
    for (const file of files) {
      const relative = workspaceRelative(file, workspace);
      const match = resolveDataset(contract, relative);

      if (match.kind === 'none' || match.kind === 'ambiguous') {
        const message =
          match.kind === 'none'
            ? '資料檔沒有對應到任何 contract dataset。'
            : '資料檔同時符合多個 contract dataset，無法判斷。請以精確的 path 區分。';
        const finding = createFinding({
          code: match.kind === 'none' ? 'action.unmatchedDataset' : 'action.ambiguousDataset',
          severity: 'breaking',
          category: 'input',
          message,
          location: { dataset: relative },
        });
        emitAnnotation(finding, relative);
        allFindings.push(finding);
        continue;
      }

      try {
        const format = detectFormat(file, match.dataset.format);
        const source = await openDataSource(file, format, limits);
        const scan = await inferSchema(source, { limits, contract: match.dataset });
        const report = analyzeCheck(scan, match.dataset, now);
        for (const f of report.findings) emitAnnotation(f, relative);
        allFindings.push(...report.findings);
      } catch (err) {
        const message = err instanceof GuardError ? err.message : '無法處理此檔案。';
        const finding = createFinding({
          code: 'file.error',
          severity: 'breaking',
          category: 'input',
          message: sanitizeLabel(message),
          location: { dataset: relative },
        });
        emitAnnotation(finding, relative);
        allFindings.push(finding);
      }
    }

    const report = buildReport({ command: 'check', findings: allFindings, generatedAt: now });
    const failed = shouldFail(report.summary, failOn);
    await emitOutputs(report, reportFormat, failed);
    if (failed) {
      core.setFailed(
        `Data contract check failed: ${report.summary.breaking} breaking, ${report.summary.warning} warning.`,
      );
    }
  } catch (err) {
    core.setFailed(err instanceof GuardError ? err.message : '發生內部錯誤。');
  }
}
