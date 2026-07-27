import { describe, expect, it } from 'vitest';
import { createFinding } from '../../src/core/findings.js';
import { buildReport } from '../../src/core/reporting/report.js';
import { renderJson } from '../../src/core/reporting/renderJson.js';
import { renderMarkdown } from '../../src/core/reporting/renderMarkdown.js';
import { renderText } from '../../src/core/reporting/renderText.js';
import type { Report } from '../../src/shared/types.js';

const ESC = String.fromCharCode(0x1b);

function reportWith(columnName: string): Report {
  return buildReport({
    command: 'check',
    findings: [
      createFinding({
        code: 'contract.typeIncompatible',
        severity: 'breaking',
        category: 'type',
        message: '型別不相容。',
        location: { dataset: 'orders', column: columnName },
      }),
    ],
    generatedAt: '2026-07-25T00:00:00.000Z',
  });
}

describe('renderJson', () => {
  it('produces strictly valid JSON with no ANSI', () => {
    const out = renderJson(reportWith(`${ESC}[31mcol`));
    const parsed = JSON.parse(out) as Report;
    expect(parsed.summary.breaking).toBe(1);
    expect(out).not.toContain(ESC);
  });
});

describe('renderMarkdown', () => {
  it('escapes injection in identifiers and neutralizes table pipes', () => {
    const out = renderMarkdown(reportWith('a|b*[x](y)'));
    expect(out).not.toContain(ESC);
    expect(out).toContain('\\|');
    expect(out).not.toContain('](y)');
  });

  it('shows a friendly line when there are no findings', () => {
    const empty = buildReport({ command: 'diff', findings: [], generatedAt: 'now' });
    expect(renderMarkdown(empty)).toContain('No schema drift');
  });
});

describe('renderText', () => {
  it('contains no ANSI when color is disabled', () => {
    const out = renderText(reportWith(`${ESC}[31mcol`), { color: false });
    expect(out).not.toContain(ESC);
  });

  it('emits controlled color codes when enabled', () => {
    const out = renderText(reportWith('col'), { color: true });
    expect(out).toContain(ESC);
  });
});
