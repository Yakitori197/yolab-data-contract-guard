/**
 * Render a report as strict, valid JSON — no ANSI, no prose, nothing but the
 * serialized report object. Safe to pipe into other tools.
 */
import type { Report } from '../../shared/types.js';

export function renderJson(report: Report): string {
  return JSON.stringify(report, null, 2);
}
