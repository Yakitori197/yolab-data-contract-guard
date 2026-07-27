/**
 * Deterministic, conservative value classification. No AI, no randomness — the
 * same input always yields the same type.
 */
import type { CellType } from '../../shared/types.js';

const BOOLEAN_RE = /^(?:true|false)$/i;
const INTEGER_RE = /^[+-]?\d+$/;
const LEADING_ZERO_RE = /^[+-]?0\d/;
// A decimal or scientific value — deliberately NOT plain integers (those are
// handled by the integer check, so overly long / leading-zero digit runs fall
// through to `string` rather than being coerced to numbers).
const NUMBER_RE = /^[+-]?(?:(?:\d+\.\d*|\.\d+)(?:[eE][+-]?\d+)?|\d+[eE][+-]?\d+)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?$/;

/** Longest run of digits we accept as a safe integer (avoids precision loss / IDs). */
const MAX_INTEGER_DIGITS = 15;

function isSafeIntegerText(text: string): boolean {
  if (!INTEGER_RE.test(text)) return false;
  if (LEADING_ZERO_RE.test(text)) return false; // "007" is a code, not a number
  const digits = text.replace(/[^\d]/g, '');
  return digits.length <= MAX_INTEGER_DIGITS;
}

/** Classify a raw string cell (CSV). Empty / whitespace-only is treated as null. */
export function classifyString(raw: string): CellType {
  const t = raw.trim();
  if (t === '') return 'null';
  if (BOOLEAN_RE.test(t)) return 'boolean';
  if (isSafeIntegerText(t)) return 'integer';
  if (NUMBER_RE.test(t)) return 'number';
  if (DATETIME_RE.test(t)) return 'datetime';
  if (DATE_RE.test(t)) return 'date';
  return 'string';
}

/** Classify a typed JSON value (JSON array / NDJSON). Respects JSON's own types. */
export function classifyJsonValue(value: unknown): CellType {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return 'boolean';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 'string';
    return Number.isInteger(value) ? 'integer' : 'number';
  }
  if (typeof value === 'string') {
    const t = value.trim();
    if (t === '') return 'null';
    if (DATETIME_RE.test(t)) return 'datetime';
    if (DATE_RE.test(t)) return 'date';
    return 'string';
  }
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'object') return 'object';
  return 'string';
}

/** Resolve the observed non-null value types of a column into one column type. */
export function resolveColumnType(observed: Iterable<CellType>): CellType {
  const types = new Set<CellType>();
  for (const t of observed) if (t !== 'null') types.add(t);
  if (types.size === 0) return 'null';
  if (types.size === 1) return [...types][0] as CellType;
  if (types.size === 2 && types.has('integer') && types.has('number')) return 'number';
  if (types.size === 2 && types.has('date') && types.has('datetime')) return 'datetime';
  return 'mixed';
}

/** A canonical, value-free-safe string form used only for in-memory uniqueness. */
export function toUniquenessKey(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/** Numeric value for min/max tracking, or null when not numeric. */
export function toComparableNumber(value: unknown, type: CellType): number | null {
  if (type !== 'integer' && type !== 'number') return null;
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  return Number.isFinite(n) ? n : null;
}
