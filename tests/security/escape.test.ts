import { describe, expect, it } from 'vitest';
import {
  basename,
  escapeMarkdown,
  escapeMarkdownTableCell,
  escapeWorkflowData,
  escapeWorkflowProperty,
  sanitizeLabel,
  stripAnsi,
} from '../../src/core/security/escape.js';

const ESC = String.fromCharCode(0x1b);

describe('stripAnsi', () => {
  it('removes ANSI color sequences', () => {
    const input = `${ESC}[31mred${ESC}[0m plain`;
    expect(stripAnsi(input)).toBe('red plain');
  });
});

describe('sanitizeLabel', () => {
  it('removes control characters and ANSI, and trims', () => {
    const input = `  ${ESC}[1mname${String.fromCharCode(7)}${String.fromCharCode(0)}  `;
    const out = sanitizeLabel(input);
    expect(out).not.toContain(ESC);
    expect(out).toContain('name');
    expect(out.startsWith(' ')).toBe(false);
  });

  it('caps overly long labels', () => {
    const out = sanitizeLabel('x'.repeat(500), 10);
    expect(out.length).toBeLessThanOrEqual(11);
    expect(out.endsWith('…')).toBe(true);
  });
});

describe('escapeMarkdown', () => {
  it('escapes link and emphasis syntax', () => {
    expect(escapeMarkdown('[click](javascript:alert)')).not.toContain('](');
    expect(escapeMarkdown('*bold*')).toBe('\\*bold\\*');
  });
});

describe('escapeMarkdownTableCell', () => {
  it('escapes pipes so the table cannot be broken', () => {
    expect(escapeMarkdownTableCell('a|b')).toContain('\\|');
  });
});

describe('escapeWorkflowData', () => {
  it('encodes CR and LF into %0D / %0A', () => {
    const input = `a${String.fromCharCode(13)}${String.fromCharCode(10)}b`;
    expect(escapeWorkflowData(input)).toBe('a%0D%0Ab');
  });

  it('encodes percent deterministically', () => {
    expect(escapeWorkflowData('100%')).toBe('100%25');
  });

  it('strips ANSI escapes before encoding', () => {
    expect(escapeWorkflowData(`${ESC}[31mx${ESC}[0m`)).toBe('x');
  });
});

describe('escapeWorkflowProperty', () => {
  it('additionally encodes colon and comma', () => {
    expect(escapeWorkflowProperty('a:b,c')).toBe('a%3Ab%2Cc');
  });
});

describe('basename', () => {
  it('strips directories from posix and windows paths', () => {
    expect(basename('/home/user/data/orders.csv')).toBe('orders.csv');
    expect(basename('C:\\Users\\x\\orders.csv')).toBe('orders.csv');
  });
});
