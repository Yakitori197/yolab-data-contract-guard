import { describe, expect, it } from 'vitest';
import { assertSafePattern } from '../../src/core/security/regexSafety.js';
import { ConfigError } from '../../src/shared/errors.js';
import { MAX_PATTERN_LENGTH } from '../../src/shared/limits.js';

describe('assertSafePattern (linear-time RE2 engine)', () => {
  it('compiles a normal pattern and enforces whole-string (anchored) matching', () => {
    const m = assertSafePattern('ORD-[0-9]{6}', 'order_id');
    expect(m.test('ORD-000001')).toBe(true);
    expect(m.test('nope')).toBe(false);
    // Anchored on both ends: a partial match with extra characters must fail.
    expect(m.test('ORD-000001-x')).toBe(false);
    expect(m.test('xORD-000001')).toBe(false);
  });

  it('handles adjacent / overlapping repetition in linear time instead of backtracking', () => {
    // These are the shapes that make a backtracking engine blow up. The first
    // group is *adjacent, overlapping* repetition (no nesting) — the exact class
    // a naive AST heuristic accepts and native RegExp chokes on: `a*a*a*a*a*b`
    // took ~216 ms on a 100-char non-matching input with the native engine. The
    // second group is the classic nested / quantified-alternation set. Under the
    // RE2 engine every one compiles and matches in linear time.
    const ambiguous = [
      'a+a+',
      'a*a*a*a*a*b',
      '.*.*.*.*X',
      '(a+)(a+)(a+)(a+)b',
      '(a+)+',
      '(a*)*',
      '(.*)+',
      '(a|aa)+',
      '((a+))+',
      '(((a+)))+',
      '((a|aa))+',
    ];
    // A long run of 'a' with no trailing 'b'/'X' is the worst case for the
    // dangerous patterns above: the input that a backtracking engine cannot
    // resolve without exploring exponentially many partitions.
    const evil = 'a'.repeat(2000);
    const start = performance.now();
    for (const pattern of ambiguous) {
      const m = assertSafePattern(pattern, 'c'); // must not throw
      m.test(evil); // result value is irrelevant; it must simply return promptly
    }
    const elapsed = performance.now() - start;
    // Linear engine: the whole batch resolves in a few milliseconds. A
    // backtracking engine would exceed this on a single pattern, so a generous
    // bound still proves there is no catastrophic backtracking (and never runs a
    // long malicious match on the test thread).
    expect(elapsed).toBeLessThan(500);
  });

  it('accepts ordinary safe patterns (grouping, classes, bounded quantifiers)', () => {
    for (const p of ['(abc)+', '(a)(b)(c)', 'a+b+', '[A-Z]{2,4}-[0-9]+', '\\d{4}-\\d{2}-\\d{2}']) {
      expect(() => assertSafePattern(p, 'c')).not.toThrow();
    }
  });

  it('rejects non-regular features the linear engine cannot accept (backreference / lookaround)', () => {
    const unsupported = [
      '(a)\\1',
      '(a)\\1+',
      '(?=a)a+',
      '(?!a)b',
      '(?<=a)b',
      '(?<!a)b+',
      '(?<n>a)\\k<n>',
    ];
    for (const p of unsupported) {
      expect(() => assertSafePattern(p, 'c')).toThrow(ConfigError);
    }
  });

  it('rejects overly long patterns and invalid regex with a ConfigError', () => {
    expect(() => assertSafePattern('a'.repeat(MAX_PATTERN_LENGTH + 1), 'c')).toThrow(/太長/);
    expect(() => assertSafePattern('([', 'c')).toThrow(ConfigError);
  });
});
