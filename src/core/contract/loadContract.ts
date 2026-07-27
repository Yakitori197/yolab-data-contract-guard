/**
 * Parse and validate a YAML data contract.
 *
 * YAML syntax errors report line:col. Schema violations report the logical path
 * inside the contract plus a friendly message. Raw exception stacks are never
 * surfaced — callers receive a {@link ConfigError} with a safe message.
 */
import type { ErrorObject, ValidateFunction } from 'ajv';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { parse, YAMLParseError } from 'yaml';

import { ConfigError } from '../../shared/errors.js';
import { MAX_CONTRACT_BYTES } from '../../shared/limits.js';
import type { Contract } from '../../shared/types.js';
import { sanitizeLabel } from '../security/escape.js';
import { CONTRACT_SCHEMA } from './contractSchema.js';

let compiled: ValidateFunction | null = null;

function getValidator(): ValidateFunction {
  if (!compiled) {
    const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true, strict: false });
    compiled = ajv.compile(CONTRACT_SCHEMA);
  }
  return compiled;
}

function firstLine(message: string): string {
  return (message.split('\n')[0] ?? message).trim();
}

function friendlyAjvMessage(error: ErrorObject): string {
  const params = error.params as Record<string, unknown>;
  switch (error.keyword) {
    case 'additionalProperties':
      return `不允許的欄位「${sanitizeLabel(params['additionalProperty'])}」。`;
    case 'required':
      return `缺少必要欄位「${sanitizeLabel(params['missingProperty'])}」。`;
    case 'enum':
      return '值不在允許的選項範圍內。';
    case 'const':
      return 'version 必須為 1。';
    case 'type':
      return `型別應為 ${sanitizeLabel(params['type'])}。`;
    case 'minItems':
      return '至少需要一個項目。';
    default:
      return sanitizeLabel(error.message ?? '設定不符合 contract schema。');
  }
}

/** Parse YAML text into a validated {@link Contract}. */
export function parseContract(yamlText: string, sourceName = 'contract'): Contract {
  // Bound the contract size in UTF-8 *bytes* before parsing (defense against
  // pathological input). `Buffer.byteLength` measures the encoded length without
  // allocating the whole byte array, so an oversized string handed straight to
  // this library API is rejected cheaply. The file adapter additionally stat-checks
  // the file so a huge contract is never read into memory in the first place.
  if (Buffer.byteLength(yamlText, 'utf8') > MAX_CONTRACT_BYTES) {
    throw new ConfigError(`contract 檔案過大（超過 ${MAX_CONTRACT_BYTES} bytes 的上限）。`, sourceName);
  }

  let data: unknown;
  try {
    data = parse(yamlText);
  } catch (err) {
    if (err instanceof YAMLParseError) {
      const pos = err.linePos?.[0];
      const location = pos ? `${sourceName}:${pos.line}:${pos.col}` : sourceName;
      throw new ConfigError(`contract YAML 格式錯誤：${firstLine(err.message)}`, location);
    }
    throw new ConfigError('無法解析 contract YAML。', sourceName);
  }

  if (data === null || data === undefined) {
    throw new ConfigError('contract 內容是空的。', sourceName);
  }

  const validate = getValidator();
  if (!validate(data)) {
    const error = validate.errors?.[0];
    const path = error?.instancePath ?? '';
    throw new ConfigError(
      `contract 設定錯誤：${error ? friendlyAjvMessage(error) : '不符合 contract schema。'}`,
      `${sourceName}${path || ' (root)'}`,
    );
  }

  return data as Contract;
}

/** Look up a dataset by name inside a contract. */
export function findDataset(contract: Contract, name: string): Contract['datasets'][number] | undefined {
  return contract.datasets.find((d) => d.name === name);
}
