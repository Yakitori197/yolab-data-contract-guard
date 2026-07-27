/**
 * Render a report as GitHub-flavoured Markdown. Every user-derived identifier is
 * escaped for table cells; messages are trusted static text but still have their
 * pipes / newlines neutralized so the table cannot be broken.
 */
import type { Finding, Report, Severity } from '../../shared/types.js';
import { escapeMarkdown, escapeMarkdownTableCell } from '../security/escape.js';

const SEVERITY_LABEL: Record<Severity, string> = {
  breaking: '🔴 breaking',
  warning: '🟡 warning',
  info: '🔵 info',
};

function safeMessage(message: string): string {
  return message.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
}

function locationText(finding: Finding): string {
  const parts = [finding.location.dataset, finding.location.column].filter(
    (x): x is string => typeof x === 'string' && x.length > 0,
  );
  return parts.length > 0 ? parts.map((p) => escapeMarkdownTableCell(p)).join(' / ') : '—';
}

export function renderMarkdown(report: Report): string {
  const lines: string[] = [];
  lines.push(`## ${escapeMarkdown(report.tool)} — \`${report.command}\``);
  lines.push('');
  lines.push(
    `- 🔴 Breaking: **${report.summary.breaking}** ・ 🟡 Warning: **${report.summary.warning}** ・ 🔵 Info: **${report.summary.info}**`,
  );
  lines.push('');

  if (report.findings.length === 0) {
    lines.push('✅ 沒有偵測到結構漂移。 No schema drift detected.');
    return `${lines.join('\n')}\n`;
  }

  lines.push('| Severity | Code | Location | Message |');
  lines.push('| --- | --- | --- | --- |');
  for (const f of report.findings) {
    lines.push(
      `| ${SEVERITY_LABEL[f.severity]} | \`${escapeMarkdownTableCell(f.code)}\` | ${locationText(f)} | ${safeMessage(f.message)} |`,
    );
  }
  return `${lines.join('\n')}\n`;
}
