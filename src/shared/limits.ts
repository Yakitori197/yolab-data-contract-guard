/**
 * Resource limits. Defaults are generous but finite; adapters can tighten them
 * via CLI flags / Action inputs. Exceeding any limit stops processing with a
 * friendly {@link LimitError}.
 */
export interface ResourceLimits {
  /** Maximum single-file size in bytes. */
  maxFileSizeBytes: number;
  /** Maximum number of data rows scanned. */
  maxRows: number;
  /** Maximum number of columns. */
  maxColumns: number;
  /** Maximum total cell count (rows × columns bound). */
  maxCells: number;
}

export const DEFAULT_LIMITS: ResourceLimits = {
  maxFileSizeBytes: 50 * 1024 * 1024, // 50 MB
  maxRows: 5_000_000,
  maxColumns: 4_096,
  maxCells: 20_000_000,
};

/** Longest value length a `pattern` is tested against (bounds ReDoS cost). */
export const MAX_PATTERN_TEST_LENGTH = 4_096;

/** Longest `pattern` source accepted in a contract. */
export const MAX_PATTERN_LENGTH = 200;

/** Per-column cap on distinct values tracked for uniqueness (memory safety). */
export const MAX_UNIQUE_TRACKED = 200_000;

/** Global cap on total distinct values tracked across ALL columns (memory safety). */
export const MAX_UNIQUE_TRACKED_TOTAL = 1_000_000;

/** Maximum size (bytes) of a contract file before it is even parsed. */
export const MAX_CONTRACT_BYTES = 1_000_000;

/** Default fraction of row-count change that raises a volume warning. */
export const DEFAULT_ROW_COUNT_DRIFT_THRESHOLD = 0.5;

/** Number of rows used to lock in column order / presence for JSON & NDJSON. */
export const TOOL_NAME = 'YoLab Data Contract Guard';

/** Contract schema version this tool understands. */
export const CONTRACT_VERSION = 1;
