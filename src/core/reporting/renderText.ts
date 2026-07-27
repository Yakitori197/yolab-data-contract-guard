/**
 * Render a report as a plain-text terminal summary. Location and message content
 * is already sanitized (no ANSI, no control chars); this renderer only adds its
 * own controlled color codes, which can be disabled for `--no-color`.
 */
import type { Report, Severity } from '../../shared/types.js';

const ESC = String.fromCharCode(0x1b);
const COLOR: Record<Severity | 'reset' | 'dim', string> = {
  breaking: `${ESC}[31m`,
  warning: `${ESC}[33m`,
  info: `${ESC}[36m`,
  reset: `${ESC}[0m`,
  dim: `${ESC}[2m`,
};

const LABEL: Record<Severity, string> = {
  breaking: 'BREAKING',
  warning: 'WARNING ',
  info: 'INFO    ',
};

export interface TextOptions {
  color: boolean;
}

export function renderText(report: Report, options: TextOptions): string {
  const paint = (text: string, code: string): string =>
    options.color ? `${code}${text}${COLOR.reset}` : text;

  const lines: string[] = [];
  lines.push(
    `${report.tool} — ${report.command}: ` +
      `${report.summary.breaking} breaking, ${report.summary.warning} warning, ${report.summary.info} info`,
  );

  if (report.findings.length === 0) {
    lines.push('OK: no schema drift detected.');
    return `${lines.join('\n')}\n`;
  }

  lines.push('');
  for (const f of report.findings) {
    const label = paint(LABEL[f.severity], COLOR[f.severity]);
    const location = [f.location.dataset, f.location.column].filter(Boolean).join('/') || '-';
    lines.push(`${label}  ${paint(f.code, COLOR.dim)}  ${location}  ${f.message}`);
  }
  return `${lines.join('\n')}\n`;
}
