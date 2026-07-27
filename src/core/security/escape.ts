/**
 * Output-sanitization utilities. Every user-derived string (column name, dataset
 * name, message fragment) MUST pass through the appropriate escaper before it
 * reaches a terminal, a Markdown document or a GitHub workflow command.
 *
 * Threats handled: ANSI escape injection, Markdown/table injection and GitHub
 * workflow command injection. Nothing here ever emits raw data values — callers
 * only pass identifiers and pre-built, value-free messages.
 *
 * Control characters are produced via String.fromCharCode (never written as
 * literals) so the source stays plain ASCII and cannot be mangled by editors.
 */

const ESC = String.fromCharCode(0x1b);
const BEL = String.fromCharCode(0x07);

// ESC-introduced CSI, OSC and two-character escape sequences.
const ANSI_PATTERN = new RegExp(
  `${ESC}(?:\\[[0-?]*[ -/]*[@-~]|\\][^${BEL}]*(?:${BEL}|${ESC}\\\\)|[@-_])`,
  'g',
);

/** Remove ANSI / terminal escape sequences. */
export function stripAnsi(input: string): string {
  return input.replace(ANSI_PATTERN, '');
}

/** Replace control characters (incl. CR/LF/TAB and lone ESC/DEL) with a space. */
export function stripControlChars(input: string): string {
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    out += code < 0x20 || code === 0x7f ? ' ' : ch;
  }
  return out;
}

/**
 * Normalize any user-derived value into a safe, single-line, length-capped label.
 * This is the baseline every other escaper builds on.
 */
export function sanitizeLabel(value: unknown, maxLength = 200): string {
  let s = typeof value === 'string' ? value : String(value ?? '');
  s = stripControlChars(stripAnsi(s)).trim();
  if (s.length > maxLength) s = `${s.slice(0, maxLength)}…`;
  return s;
}

const MARKDOWN_SPECIAL = /[\\`*_{}[\]()#+\-.!|<>~]/g;

/** Escape Markdown so a label renders literally (no links, emphasis or headings). */
export function escapeMarkdown(value: unknown): string {
  return sanitizeLabel(value).replace(MARKDOWN_SPECIAL, (m) => `\\${m}`);
}

/**
 * Escape a value for a Markdown table cell. `escapeMarkdown` already escapes the
 * pipe (it is in MARKDOWN_SPECIAL) and `sanitizeLabel` already removes newlines,
 * so this must NOT escape the pipe again — doing so would double-escape it.
 */
export function escapeMarkdownTableCell(value: unknown): string {
  return escapeMarkdown(value);
}

/**
 * Escape data for a GitHub workflow command body (mirrors @actions/core):
 * strips ANSI, encodes `%`, CR and LF, and neutralizes other control characters.
 */
export function escapeWorkflowData(value: unknown): string {
  const input = stripAnsi(typeof value === 'string' ? value : String(value ?? ''));
  let out = '';
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    if (ch === '%') out += '%25';
    else if (ch === '\r') out += '%0D';
    else if (ch === '\n') out += '%0A';
    else if (code < 0x20 || code === 0x7f) out += ' ';
    else out += ch;
  }
  return out;
}

/** Escape a GitHub workflow command *property* value (also encodes `:` and `,`). */
export function escapeWorkflowProperty(value: unknown): string {
  return escapeWorkflowData(value).replace(/:/g, '%3A').replace(/,/g, '%2C');
}

/** Reduce a path to its basename so absolute local paths never leak into output. */
export function basename(path: string): string {
  const parts = String(path).split(/[\\/]/);
  return parts[parts.length - 1] || String(path);
}
