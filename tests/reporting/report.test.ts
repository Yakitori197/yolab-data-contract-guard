import { describe, expect, it } from 'vitest';
import { createFinding } from '../../src/core/findings.js';
import { buildReport, shouldFail, summarize } from '../../src/core/reporting/report.js';
import type { Finding, Severity } from '../../src/shared/types.js';

function f(severity: Severity, code = 'x'): Finding {
  return createFinding({ code, severity, category: 'schema', message: 'm', location: {} });
}

describe('summarize & buildReport', () => {
  it('counts severities and sorts most-severe first', () => {
    const report = buildReport({
      command: 'diff',
      findings: [f('info'), f('breaking'), f('warning')],
      generatedAt: '2026-07-25T00:00:00.000Z',
    });
    expect(report.summary).toMatchObject({ breaking: 1, warning: 1, info: 1, total: 3 });
    expect(report.findings[0]?.severity).toBe('breaking');
    expect(report.findings[2]?.severity).toBe('info');
    expect(report.tool).toBe('YoLab Data Contract Guard');
  });

  it('summarize handles an empty list', () => {
    expect(summarize([])).toEqual({ breaking: 0, warning: 0, info: 0, total: 0 });
  });
});

describe('shouldFail policy', () => {
  const s = (breaking: number, warning: number) => ({ breaking, warning, info: 0, total: breaking + warning });

  it('breaking policy fails only on breaking', () => {
    expect(shouldFail(s(1, 0), 'breaking')).toBe(true);
    expect(shouldFail(s(0, 5), 'breaking')).toBe(false);
  });

  it('warning policy fails on breaking or warning', () => {
    expect(shouldFail(s(0, 1), 'warning')).toBe(true);
    expect(shouldFail(s(0, 0), 'warning')).toBe(false);
  });

  it('never policy never fails', () => {
    expect(shouldFail(s(5, 5), 'never')).toBe(false);
  });
});
