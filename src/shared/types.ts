/**
 * Central domain types for YoLab Data Contract Guard.
 *
 * These are framework-free (no Node process, no GitHub context, no console) so
 * the whole analysis pipeline can be unit-tested in isolation.
 *
 * Privacy note: nothing here is meant to carry raw cell values. Schemas and
 * findings describe *shape*, *location* and *counts* only.
 */

/** Supported input data formats. */
export type DataFormat = 'csv' | 'json' | 'ndjson';

/** Inferred type of a single value or the resolved type of a column. */
export type CellType =
  | 'null'
  | 'boolean'
  | 'integer'
  | 'number'
  | 'string'
  | 'date'
  | 'datetime'
  | 'object'
  | 'array'
  | 'mixed';

/** Per-column inferred schema. Ratios are 0..1, rounded for stability. */
export interface ColumnSchema {
  /** Column name (header for CSV, key for JSON/NDJSON). */
  name: string;
  /** 0-based position in column order. */
  index: number;
  /** Resolved type across all sampled rows. */
  type: CellType;
  /** True when at least one null/empty value was observed. */
  nullable: boolean;
  /** Fraction of rows in which this column was present (keys can be absent in JSON). */
  presenceRatio: number;
  /** Fraction of present rows whose value was null/empty. */
  nullRatio: number;
  /** Distinct non-null values / non-null count (uniqueness). Statistic only. */
  uniqueRatio: number;
  /** True when unique tracking hit its cap and the ratio is a lower bound. */
  uniqueRatioApprox: boolean;
  /** Count of each observed value type (statistics only, no values). */
  typeBreakdown: Partial<Record<CellType, number>>;
}

/** A schema inferred from a data file (or loaded from a snapshot). */
export interface InferredSchema {
  format: DataFormat;
  columns: ColumnSchema[];
  columnCount: number;
  /** Total data rows scanned (excludes the CSV header row). */
  rowCount: number;
  /** Number of rows actually sampled/scanned (equals rowCount unless truncated). */
  sampledRows: number;
}

/** A single column definition inside a data contract. */
export interface ColumnContract {
  name: string;
  type?: CellType;
  required?: boolean;
  nullable?: boolean;
  unique?: boolean;
  /** Allowed values. Never echoed back in any report. */
  allowedValues?: Array<string | number | boolean>;
  min?: number;
  max?: number;
  /** Anchored regular expression source (validated, never executed as code). */
  pattern?: string;
  description?: string;
}

/** A dataset section of a contract. */
export interface DatasetContract {
  name: string;
  path?: string;
  format: DataFormat;
  delimiter?: string;
  encoding?: string;
  columns: ColumnContract[];
  allowAdditionalColumns?: boolean;
  enforceColumnOrder?: boolean;
  /** Warn when |current-baseline| row count differs by more than this fraction (0..1). */
  rowCountDriftThreshold?: number;
}

/** The full parsed & validated contract. */
export interface Contract {
  version: number;
  datasets: DatasetContract[];
}

/** Severity of a finding. */
export type Severity = 'breaking' | 'warning' | 'info';

/** Where a finding applies. No raw values, no absolute paths. */
export interface FindingLocation {
  dataset?: string;
  column?: string;
  columnIndex?: number;
}

/** A single drift / validation finding. */
export interface Finding {
  /** Stable machine code, e.g. "column.removed", "type.incompatible". */
  code: string;
  severity: Severity;
  /** Coarse category, e.g. "schema", "type", "constraint", "order", "volume". */
  category: string;
  /** Human-readable, value-free description. */
  message: string;
  location: FindingLocation;
  /** Numeric metrics only (counts / ratios). Never raw data. */
  metrics?: Record<string, number>;
}

/** Report severity roll-up. */
export interface ReportSummary {
  breaking: number;
  warning: number;
  info: number;
  total: number;
}

/** The complete, serializable analysis report. */
export interface Report {
  tool: string;
  version: number;
  generatedAt: string;
  command: 'check' | 'diff' | 'init';
  summary: ReportSummary;
  findings: Finding[];
  /** Optional schema snapshot (used by init / diff). */
  schema?: InferredSchema;
}
