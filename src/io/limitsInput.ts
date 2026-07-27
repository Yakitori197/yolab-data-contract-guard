/**
 * Shared parsing of resource-limit inputs (used by both the CLI and the Action).
 * Adapter-level: throws {@link ConfigError} with friendly, value-free messages.
 */
import { ConfigError, DEFAULT_LIMITS, type ResourceLimits } from '../core/index.js';

export function parsePositiveInt(raw: string, label: string): number {
  if (!/^\d+$/.test(raw.trim())) throw new ConfigError(`${label} 必須是正整數。`);
  const n = Number.parseInt(raw.trim(), 10);
  if (!Number.isSafeInteger(n) || n <= 0) throw new ConfigError(`${label} 超出可用範圍。`);
  return n;
}

export function parseSize(raw: string): number {
  const match = /^(\d+)(b|kb|mb|gb)?$/i.exec(raw.trim());
  if (!match) throw new ConfigError('檔案大小格式錯誤（例如 10mb、500kb、1048576）。');
  const value = Number.parseInt(match[1] ?? '0', 10);
  const unit = (match[2] ?? 'b').toLowerCase();
  const multiplier = unit === 'gb' ? 1024 ** 3 : unit === 'mb' ? 1024 ** 2 : unit === 'kb' ? 1024 : 1;
  const bytes = value * multiplier;
  if (!Number.isSafeInteger(bytes) || bytes <= 0) throw new ConfigError('檔案大小超出可用範圍。');
  return bytes;
}

export function resolveLimits(maxRows: string | undefined, maxFileSize: string | undefined): ResourceLimits {
  const limits: ResourceLimits = { ...DEFAULT_LIMITS };
  if (maxRows !== undefined && maxRows !== '') limits.maxRows = parsePositiveInt(maxRows, '--max-rows');
  if (maxFileSize !== undefined && maxFileSize !== '') limits.maxFileSizeBytes = parseSize(maxFileSize);
  return limits;
}
