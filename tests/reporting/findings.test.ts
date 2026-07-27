import { describe, expect, it } from 'vitest';
import { createFinding, sortFindings } from '../../src/core/findings.js';

const ESC = String.fromCharCode(0x1b);

describe('createFinding', () => {
  it('sanitizes location identifiers', () => {
    const finding = createFinding({
      code: 'x',
      severity: 'warning',
      category: 'schema',
      message: 'm',
      location: { dataset: `${ESC}[31mds`, column: `col${String.fromCharCode(0)}` },
    });
    expect(finding.location.dataset).not.toContain(ESC);
    expect(finding.location.column).toBe('col');
  });
});

describe('sortFindings', () => {
  it('orders breaking, then warning, then info', () => {
    const mk = (severity: 'breaking' | 'warning' | 'info') =>
      createFinding({ code: 'c', severity, category: 'schema', message: 'm', location: {} });
    const sorted = sortFindings([mk('info'), mk('breaking'), mk('warning')]);
    expect(sorted.map((f) => f.severity)).toEqual(['breaking', 'warning', 'info']);
  });
});
