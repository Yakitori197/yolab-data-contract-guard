/**
 * Finding factory. Location identifiers (dataset / column names) are sanitized
 * here so no control characters or ANSI escapes ever enter a finding. Messages
 * must be built from safe static text plus types / counts only — never raw data
 * values and never unescaped identifiers (those live in `location`).
 */
import type { Finding, FindingLocation, Severity } from '../shared/types.js';
import { sanitizeLabel } from './security/escape.js';

export interface FindingInput {
  code: string;
  severity: Severity;
  category: string;
  message: string;
  location: FindingLocation;
  metrics?: Record<string, number>;
}

export function createFinding(input: FindingInput): Finding {
  const location: FindingLocation = {};
  if (input.location.dataset !== undefined) location.dataset = sanitizeLabel(input.location.dataset);
  if (input.location.column !== undefined) location.column = sanitizeLabel(input.location.column);
  if (input.location.columnIndex !== undefined) location.columnIndex = input.location.columnIndex;

  const finding: Finding = {
    code: input.code,
    severity: input.severity,
    category: input.category,
    message: input.message,
    location,
  };
  if (input.metrics) finding.metrics = input.metrics;
  return finding;
}

/** Order used when sorting findings for display (most severe first). */
export const SEVERITY_RANK: Record<Severity, number> = { breaking: 0, warning: 1, info: 2 };

export function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      (a.location.dataset ?? '').localeCompare(b.location.dataset ?? '') ||
      (a.location.column ?? '').localeCompare(b.location.column ?? '') ||
      a.code.localeCompare(b.code),
  );
}
