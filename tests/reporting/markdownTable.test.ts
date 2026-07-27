import { describe, expect, it } from 'vitest';
import { createFinding } from '../../src/core/findings.js';
import { buildReport } from '../../src/core/reporting/report.js';
import { renderMarkdown } from '../../src/core/reporting/renderMarkdown.js';
import { escapeMarkdownTableCell } from '../../src/core/security/escape.js';

const ESC = String.fromCharCode(0x1b);

describe('escapeMarkdownTableCell', () => {
  it('escapes a pipe with a single backslash (no double-escape)', () => {
    expect(escapeMarkdownTableCell('a|b')).toBe('a\\|b');
  });
});

describe('renderMarkdown table safety', () => {
  it('a malicious column name cannot add columns, rows, links, HTML or ANSI', () => {
    const nastyName = `a|b${String.fromCharCode(10)}col](http://evil)\`<script>alert(1)</script>*_${ESC}[31m`;
    const report = buildReport({
      command: 'check',
      findings: [
        createFinding({
          code: 'contract.typeIncompatible',
          severity: 'breaking',
          category: 'type',
          message: '型別不相容。',
          location: { dataset: 'orders', column: nastyName },
        }),
      ],
      generatedAt: '2026-07-25T00:00:00.000Z',
    });

    const md = renderMarkdown(report);
    const tableRows = md.split('\n').filter((line) => line.startsWith('|'));

    // header + separator + exactly one finding row — the pipe did not add a column/row.
    expect(tableRows).toHaveLength(3);
    expect(md).not.toContain('](http://evil)'); // no live link
    expect(md).not.toContain('<script>'); // angle brackets escaped
    expect(md).not.toContain(ESC); // no ANSI
    expect(md).not.toContain('col]('); // link text neutralized
  });
});
