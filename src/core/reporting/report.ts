/**
 * Assemble the serializable {@link Report} and decide pass/fail from a policy.
 * Pure and deterministic: findings in, report out. The timestamp is injected by
 * the caller so the core never reads the clock.
 */
import { TOOL_NAME } from '../../shared/limits.js';
import type { Finding, InferredSchema, Report, ReportSummary } from '../../shared/types.js';
import { sortFindings } from '../findings.js';

export const REPORT_VERSION = 1;

export type FailOn = 'breaking' | 'warning' | 'never';

export function summarize(findings: readonly Finding[]): ReportSummary {
  let breaking = 0;
  let warning = 0;
  let info = 0;
  for (const f of findings) {
    if (f.severity === 'breaking') breaking += 1;
    else if (f.severity === 'warning') warning += 1;
    else info += 1;
  }
  return { breaking, warning, info, total: findings.length };
}

export interface BuildReportInput {
  command: Report['command'];
  findings: Finding[];
  generatedAt: string;
  schema?: InferredSchema | undefined;
}

export function buildReport(input: BuildReportInput): Report {
  const findings = sortFindings(input.findings);
  const report: Report = {
    tool: TOOL_NAME,
    version: REPORT_VERSION,
    generatedAt: input.generatedAt,
    command: input.command,
    summary: summarize(findings),
    findings,
  };
  if (input.schema) report.schema = input.schema;
  return report;
}

/** Given a policy, does this summary constitute a failure (exit code 1)? */
export function shouldFail(summary: ReportSummary, failOn: FailOn): boolean {
  if (failOn === 'never') return false;
  if (failOn === 'warning') return summary.breaking > 0 || summary.warning > 0;
  return summary.breaking > 0;
}
