/**
 * Problem-detail handling (docs/api/errors.md). Every failed call becomes an ApiError; screens switch on `code`,
 * show `detail`, and fall back to a generic message for codes they do not know.
 */
import type { components } from './schema';

export type ProblemCode = components['schemas']['Problem']['code'];

/** Field name to message, parsed from a `VALIDATION_FAILED` detail (`field message; field message`). */
export type FieldErrors = Record<string, string>;

/** A failed API call, or a network failure (status 0). */
export class ApiError extends Error {
  /**
   * @param status HTTP status, or 0 when the request never reached the server
   * @param code stable problem code; absent for 401/403 (no body) and network failures
   * @param detail text safe to show the user, when the server sent one
   * @param requestId the X-Request-Id to quote when reporting an unexpected error
   * @param retryAfterSeconds seconds from Retry-After on 409 REQUEST_IN_PROGRESS or 429
   */
  constructor(
    readonly status: number,
    readonly code: ProblemCode | undefined,
    readonly detail: string | undefined,
    readonly requestId: string | undefined,
    readonly retryAfterSeconds: number | undefined,
  ) {
    super(detail ?? code ?? `HTTP ${status}`);
    this.name = 'ApiError';
  }

  /** True when the request did not reach the server (offline, DNS, refused). */
  get isNetwork(): boolean {
    return this.status === 0;
  }

  /** Field errors from a `VALIDATION_FAILED` detail; empty for every other error. */
  get fieldErrors(): FieldErrors {
    if (this.code !== 'VALIDATION_FAILED' || !this.detail) return {};
    const result: FieldErrors = {};
    for (const part of this.detail.split(';')) {
      const trimmed = part.trim();
      const space = trimmed.indexOf(' ');
      if (space > 0) result[trimmed.slice(0, space)] = trimmed.slice(space + 1);
    }
    return result;
  }
}

/** Builds an ApiError from a failed response and the body openapi-fetch already read. */
export function toApiError(response: Response, body: unknown): ApiError {
  const problem = typeof body === 'object' && body !== null ? (body as Partial<components['schemas']['Problem']>) : {};
  const retryAfter = Number(response.headers.get('Retry-After'));
  return new ApiError(
    response.status,
    problem.code,
    problem.detail,
    response.headers.get('X-Request-Id') ?? undefined,
    Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
  );
}

/** The sentence to show for an error a screen does not handle specially. */
export function describeError(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Try again.';
  if (error.isNetwork) return 'Cannot reach the server. Check your connection and try again.';
  if (error.status === 403) return 'You do not have access to do this.';
  if (error.status === 404) return 'This record no longer exists.';
  if (error.status >= 500) return 'Something went wrong on the server. Try again later.';
  // 409, 422 and 429 details are written for people (errors.md); other 4xx are client bugs.
  if (error.detail && [409, 422, 429].includes(error.status)) return error.detail;
  return 'Something went wrong. Try again.';
}
