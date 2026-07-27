/**
 * Typed, user-facing errors. Each carries a friendly, value-free message and a
 * `kind` that adapters map to a process exit code (all map to exit code 2).
 *
 * Raw exception stacks are never shown to end users — adapters print `.message`
 * (and optional `.location`) only.
 */
export type GuardErrorKind = 'config' | 'input' | 'limit' | 'internal';

export class GuardError extends Error {
  readonly kind: GuardErrorKind;
  /** Optional location hint (e.g. "contracts.yml:12:5"). Never contains raw data. */
  readonly location: string | undefined;

  constructor(kind: GuardErrorKind, message: string, location?: string) {
    super(message);
    this.name = 'GuardError';
    this.kind = kind;
    this.location = location;
  }
}

/** Problem with the contract / configuration (structure, schema validation). */
export class ConfigError extends GuardError {
  constructor(message: string, location?: string) {
    super('config', message, location);
    this.name = 'ConfigError';
  }
}

/** Problem with the input data (missing, unreadable, malformed). */
export class InputError extends GuardError {
  constructor(message: string, location?: string) {
    super('input', message, location);
    this.name = 'InputError';
  }
}

/** A resource limit (file size, rows, columns, cells) was exceeded. */
export class LimitError extends GuardError {
  constructor(message: string, location?: string) {
    super('limit', message, location);
    this.name = 'LimitError';
  }
}
