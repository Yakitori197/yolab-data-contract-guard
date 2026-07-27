import { describe, expect, it } from 'vitest';
import { parseCliArgs } from '../../src/cli/args.js';
import { ConfigError } from '../../src/shared/errors.js';

describe('parseCliArgs', () => {
  it('parses a check command with options', () => {
    const parsed = parseCliArgs([
      'check',
      'data.csv',
      '--contract',
      'c.yml',
      '--format',
      'json',
      '--fail-on',
      'warning',
      '--max-rows',
      '1000',
      '--max-file-size',
      '2mb',
    ]);
    expect(parsed.command).toBe('check');
    expect(parsed.operands).toEqual(['data.csv']);
    expect(parsed.options.contract).toBe('c.yml');
    expect(parsed.options.outputFormat).toBe('json');
    expect(parsed.options.failOn).toBe('warning');
    expect(parsed.options.limits.maxRows).toBe(1000);
    expect(parsed.options.limits.maxFileSizeBytes).toBe(2 * 1024 * 1024);
  });

  it('defaults command to help and honors --version', () => {
    expect(parseCliArgs([]).command).toBe('help');
    expect(parseCliArgs(['--version']).command).toBe('version');
    expect(parseCliArgs(['-h']).command).toBe('help');
  });

  it('rejects an invalid output format', () => {
    expect(() => parseCliArgs(['check', 'x', '--format', 'xml'])).toThrow(ConfigError);
  });

  it('rejects an invalid fail-on', () => {
    expect(() => parseCliArgs(['check', 'x', '--fail-on', 'always'])).toThrow(ConfigError);
  });

  it('rejects a malformed max-file-size', () => {
    expect(() => parseCliArgs(['check', 'x', '--max-file-size', 'huge'])).toThrow(ConfigError);
  });

  it('rejects an unknown option', () => {
    expect(() => parseCliArgs(['check', '--bogus'])).toThrow(ConfigError);
  });
});
