import { describe, expect, it } from 'vitest';
import { compareTypes } from '../../src/core/drift/typeCompat.js';

describe('compareTypes', () => {
  it('treats identity and widenings as compatible', () => {
    expect(compareTypes('integer', 'integer')).toBe('compatible');
    expect(compareTypes('integer', 'number')).toBe('compatible');
    expect(compareTypes('date', 'datetime')).toBe('compatible');
    expect(compareTypes('mixed', 'integer')).toBe('compatible');
  });

  it('treats string -> mixed and appearance of data as warnings', () => {
    expect(compareTypes('string', 'mixed')).toBe('warning');
    expect(compareTypes('null', 'integer')).toBe('warning');
  });

  it('treats narrowings, incompatible changes and data loss as breaking', () => {
    expect(compareTypes('number', 'integer')).toBe('breaking');
    expect(compareTypes('datetime', 'date')).toBe('breaking');
    expect(compareTypes('integer', 'mixed')).toBe('breaking');
    expect(compareTypes('string', 'integer')).toBe('breaking');
    expect(compareTypes('integer', 'null')).toBe('breaking');
  });
});
