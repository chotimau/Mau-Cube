export type DatabaseErrorCode =
  | 'ALREADY_OPEN'
  | 'NOT_OPEN'
  | 'OPEN_FAILED'
  | 'QUERY_FAILED'
  | 'MIGRATION_FAILED'
  | 'CLOSE_FAILED';

/** Error type for all database foundation failures. Keeps low-level messages out of the UI. */
export class DatabaseError extends Error {
  readonly code: DatabaseErrorCode;

  constructor(code: DatabaseErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'DatabaseError';
    this.code = code;
  }
}

export function toDatabaseError(
  code: DatabaseErrorCode,
  message: string,
  cause: unknown,
): DatabaseError {
  if (cause instanceof DatabaseError) {
    return cause;
  }
  const detail = cause instanceof Error ? cause.message : String(cause);
  return new DatabaseError(code, `${message}: ${detail}`, { cause });
}
