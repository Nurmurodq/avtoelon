/**
 * Typed application errors. Server actions and route handlers convert them to
 * stable error codes that the UI translates (see messages/*.json → errors.*).
 */
export const ERROR_CODES = [
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "VALIDATION",
  "RATE_LIMITED",
  "CONFLICT",
  "LIMIT_REACHED",
  "ACCOUNT_SUSPENDED",
  "DUPLICATE_LISTING",
  "INVALID_STATE",
  "UPLOAD_FAILED",
  "PAYMENT_UNAVAILABLE",
  "SMS_UNAVAILABLE",
  "SPAM_DETECTED",
  "INTERNAL",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fields?: Record<string, string[]>;

  constructor(code: ErrorCode, message?: string, options?: { fields?: Record<string, string[]>; cause?: unknown }) {
    super(message ?? code, { cause: options?.cause });
    this.name = "AppError";
    this.code = code;
    this.fields = options?.fields;
    this.status = statusFor(code);
  }
}

function statusFor(code: ErrorCode): number {
  switch (code) {
    case "UNAUTHORIZED":
      return 401;
    case "FORBIDDEN":
    case "ACCOUNT_SUSPENDED":
      return 403;
    case "NOT_FOUND":
      return 404;
    case "VALIDATION":
      return 422;
    case "RATE_LIMITED":
      return 429;
    case "CONFLICT":
    case "DUPLICATE_LISTING":
    case "INVALID_STATE":
    case "LIMIT_REACHED":
      return 409;
    case "PAYMENT_UNAVAILABLE":
    case "SMS_UNAVAILABLE":
      return 503;
    default:
      return 500;
  }
}

/** Maps Postgres errors raised by RLS / constraints / guard triggers to AppErrors. */
export function fromDatabaseError(error: unknown): AppError | null {
  const err = (error as { cause?: unknown })?.cause ?? error;
  const code = (err as { code?: string })?.code;
  if (!code) return null;
  switch (code) {
    case "42501": // insufficient_privilege / RLS violation / guard trigger
      return new AppError("FORBIDDEN", (err as Error).message, { cause: err });
    case "23505": // unique_violation
      return new AppError("CONFLICT", (err as Error).message, { cause: err });
    case "23514": // check_violation
    case "23502": // not_null_violation
    case "22P02": // invalid_text_representation
      return new AppError("VALIDATION", (err as Error).message, { cause: err });
    case "23503": // foreign_key_violation
      return new AppError("NOT_FOUND", (err as Error).message, { cause: err });
    default:
      return null;
  }
}
