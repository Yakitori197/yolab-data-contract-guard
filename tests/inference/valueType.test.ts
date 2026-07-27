import { describe, expect, it } from 'vitest';
import {
  classifyJsonValue,
  classifyString,
  resolveColumnType,
  toComparableNumber,
  toUniquenessKey,
} from '../../src/core/inference/valueType.js';

describe('classifyString', () => {
  it('classifies each supported type conservatively', () => {
    expect(classifyString('')).toBe('null');
    expect(classifyString('   ')).toBe('null');
    expect(classifyString('true')).toBe('boolean');
    expect(classifyString('FALSE')).toBe('boolean');
    expect(classifyString('42')).toBe('integer');
    expect(classifyString('-7')).toBe('integer');
    expect(classifyString('3.14')).toBe('number');
    expect(classifyString('1e5')).toBe('number');
    expect(classifyString('2026-01-05')).toBe('date');
    expect(classifyString('2026-01-05T10:30:00Z')).toBe('datetime');
    expect(classifyString('hello')).toBe('string');
  });

  it('treats leading-zero and oversized digit runs as strings (codes / ids)', () => {
    expect(classifyString('007')).toBe('string');
    expect(classifyString('12345678901234567890')).toBe('string');
  });
});

describe('classifyJsonValue', () => {
  it('respects native JSON types', () => {
    expect(classifyJsonValue(null)).toBe('null');
    expect(classifyJsonValue(true)).toBe('boolean');
    expect(classifyJsonValue(42)).toBe('integer');
    expect(classifyJsonValue(3.14)).toBe('number');
    expect(classifyJsonValue('')).toBe('null');
    expect(classifyJsonValue('2026-01-05')).toBe('date');
    expect(classifyJsonValue('text')).toBe('string');
    expect(classifyJsonValue([1, 2])).toBe('array');
    expect(classifyJsonValue({ a: 1 })).toBe('object');
  });

  it('does not treat numeric strings as numbers (JSON is already typed)', () => {
    expect(classifyJsonValue('42')).toBe('string');
  });
});

describe('resolveColumnType', () => {
  it('merges widenable types and flags real mixes', () => {
    expect(resolveColumnType([])).toBe('null');
    expect(resolveColumnType(['null'])).toBe('null');
    expect(resolveColumnType(['integer', 'integer'])).toBe('integer');
    expect(resolveColumnType(['integer', 'number'])).toBe('number');
    expect(resolveColumnType(['date', 'datetime'])).toBe('datetime');
    expect(resolveColumnType(['string'])).toBe('string');
    expect(resolveColumnType(['integer', 'string'])).toBe('mixed');
  });
});

describe('helpers', () => {
  it('produces stable uniqueness keys and comparable numbers', () => {
    expect(toUniquenessKey('  a  ')).toBe('a');
    expect(toUniquenessKey(5)).toBe('5');
    expect(toComparableNumber('42', 'integer')).toBe(42);
    expect(toComparableNumber('x', 'string')).toBeNull();
  });
});
