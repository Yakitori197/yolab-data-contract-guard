/**
 * Contract `pattern` compilation backed by a linear-time engine (re2js).
 *
 * The tool matches user-supplied contract patterns against untrusted data
 * values, so pattern matching is a ReDoS surface. JavaScript's native `RegExp`
 * is a backtracking engine and can be driven into super-linear — up to
 * exponential — time not only by nested quantifiers like `(a+)+`, but also by
 * plain *adjacent, overlapping* repetition such as `a+a+`, `a*a*a*a*a*b`,
 * `.*.*.*.*X` or `(a+)(a+)(a+)(a+)b`. Statically *detecting* every such shape is
 * an unreliable game of whack-a-mole (each heuristic has a bypass), so instead
 * of trying to reject dangerous patterns we **match with an engine that cannot
 * backtrack at all**.
 *
 * `re2js` is a pure-JavaScript port of Google RE2. It compiles a pattern to a
 * finite automaton and matches in time linear in the input length, independent
 * of the pattern's shape — so there is no pattern that can cause super-linear
 * matching, and no per-shape blocklist to keep up to date. Being a purely
 * JavaScript package (no native addon), it bundles into the GitHub Action the
 * same way it runs in the CLI.
 *
 * RE2 only accepts the *regular* (finite-automaton) subset. The non-regular
 * features — backreferences and lookaround — cannot be matched in linear time
 * and therefore fail to compile; we surface those (and any syntax error) as a
 * {@link ConfigError}. A pattern-length cap keeps compilation itself bounded,
 * and the caller additionally caps the length of every value it tests.
 */
import { RE2JS } from 're2js';
import { ConfigError } from '../../shared/errors.js';
import { MAX_PATTERN_LENGTH } from '../../shared/limits.js';
import { sanitizeLabel } from './escape.js';

/**
 * A compiled contract pattern. `test` reports whether the WHOLE value matches
 * (anchored on both ends), always in time linear in the value length.
 */
export interface PatternMatcher {
  test(value: string): boolean;
}

/**
 * Validate and compile a contract pattern with the linear-time RE2 engine.
 * Throws a {@link ConfigError} (never a raw exception) when the pattern is too
 * long, syntactically invalid, or uses a non-regular feature (backreference /
 * lookaround) that the linear engine cannot accept.
 */
export function assertSafePattern(pattern: string, columnName: string): PatternMatcher {
  const where = `欄位「${sanitizeLabel(columnName)}」的 pattern`;

  if (pattern.length > MAX_PATTERN_LENGTH) {
    throw new ConfigError(`${where}太長（上限 ${MAX_PATTERN_LENGTH} 字元）。`);
  }

  try {
    const compiled = RE2JS.compile(pattern);
    // `matcher(value).matches()` requires the ENTIRE value to match, matching
    // the previous `^(?:…)$` anchoring — in guaranteed linear time.
    return { test: (value: string): boolean => compiled.matcher(value).matches() };
  } catch {
    // Invalid syntax, or a non-regular feature the linear engine rejects
    // (backreference / lookaround). Either way the pattern is not allowed.
    throw new ConfigError(
      `${where}不是有效或受支援的正規表達式：線性比對引擎不支援 backreference／lookaround 等回溯特性，請改寫為正規子集（例如以字元類別取代）。`,
    );
  }
}
