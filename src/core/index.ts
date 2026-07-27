/**
 * Public surface of the analysis core. Adapters (CLI / Action) and programmatic
 * consumers import from here only.
 */
export * from '../shared/types.js';
export { DEFAULT_LIMITS, type ResourceLimits, TOOL_NAME, CONTRACT_VERSION } from '../shared/limits.js';
export { GuardError, ConfigError, InputError, LimitError, type GuardErrorKind } from '../shared/errors.js';

export { inferSchema, type DataSource, type InferOptions } from './inference/index.js';
export { SchemaScanner, type ScanResult, type ColumnStats } from './inference/scan.js';
export { classifyString, classifyJsonValue, resolveColumnType } from './inference/valueType.js';

export { parseContract, findDataset } from './contract/loadContract.js';
export { contractFromSchema, stringifyContract, type InitOptions } from './contract/fromSchema.js';
export { CONTRACT_SCHEMA } from './contract/contractSchema.js';

export { checkContract, typeSatisfies } from './validation/checkContract.js';
export { diffSchemas, type DiffOptions } from './drift/diffSchemas.js';
export { compareTypes, type Compatibility } from './drift/typeCompat.js';

export { analyzeCheck, analyzeDiff, analyzeInit, type InitResult } from './analyze.js';
export { buildReport, summarize, shouldFail, REPORT_VERSION, type FailOn } from './reporting/report.js';
export { renderJson } from './reporting/renderJson.js';
export { renderMarkdown } from './reporting/renderMarkdown.js';
export { renderText, type TextOptions } from './reporting/renderText.js';

export { createFinding, sortFindings, SEVERITY_RANK } from './findings.js';
export {
  sanitizeLabel,
  stripAnsi,
  escapeMarkdown,
  escapeMarkdownTableCell,
  escapeWorkflowData,
  escapeWorkflowProperty,
  basename,
} from './security/escape.js';
