/**
 * Pure orchestration for the three commands. Each takes already-scanned inputs
 * plus an injected timestamp and returns a serializable {@link Report}. No file
 * I/O, no clock, no process — adapters (CLI / Action) wire those in.
 */
import type { DatasetContract, InferredSchema, Report } from '../shared/types.js';
import { contractFromSchema, stringifyContract, type InitOptions } from './contract/fromSchema.js';
import { diffSchemas, type DiffOptions } from './drift/diffSchemas.js';
import { createFinding } from './findings.js';
import type { ScanResult } from './inference/scan.js';
import { buildReport } from './reporting/report.js';
import { checkContract } from './validation/checkContract.js';

function parseWarningFindings(warnings: readonly string[], dataset: string) {
  return warnings.map((message) =>
    createFinding({
      code: 'parse.warning',
      severity: 'info' as const,
      category: 'parse',
      message,
      location: { dataset },
    }),
  );
}

export function analyzeCheck(scan: ScanResult, dataset: DatasetContract, now: string): Report {
  const findings = checkContract(scan, dataset);
  findings.push(...parseWarningFindings(scan.parseWarnings, dataset.name));
  return buildReport({ command: 'check', findings, generatedAt: now, schema: scan.schema });
}

export function analyzeDiff(
  baseline: InferredSchema,
  current: InferredSchema,
  options: DiffOptions,
  now: string,
): Report {
  const findings = diffSchemas(baseline, current, options);
  return buildReport({ command: 'diff', findings, generatedAt: now, schema: current });
}

export interface InitResult {
  report: Report;
  contractYaml: string;
}

export function analyzeInit(scan: ScanResult, options: InitOptions, now: string): InitResult {
  const contract = contractFromSchema(scan.schema, options);
  const contractYaml = stringifyContract(contract);
  const findings = parseWarningFindings(scan.parseWarnings, options.datasetName);
  const report = buildReport({ command: 'init', findings, generatedAt: now, schema: scan.schema });
  return { report, contractYaml };
}
