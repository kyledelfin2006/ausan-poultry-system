/** Problem details become ApiErrors with field errors and safe user messages. */
import { describe, expect, it } from 'vitest';
import { ApiError, describeError, toApiError } from './errors';

describe('toApiError', () => {
  it('reads code, detail, request id and Retry-After', () => {
    const response = new Response(null, { status: 429, headers: { 'Retry-After': '42', 'X-Request-Id': 'req-1' } });
    const error = toApiError(response, { code: 'TOO_MANY_REQUESTS', detail: 'Too many attempts', status: 429, title: 'Too Many Requests' });
    expect(error).toMatchObject({ status: 429, code: 'TOO_MANY_REQUESTS', detail: 'Too many attempts', requestId: 'req-1', retryAfterSeconds: 42 });
  });
  it('handles a 401 with no body', () => {
    const error = toApiError(new Response(null, { status: 401 }), '');
    expect(error.code).toBeUndefined();
    expect(error.status).toBe(401);
  });
});

describe('fieldErrors', () => {
  it('splits a VALIDATION_FAILED detail into fields', () => {
    const error = new ApiError(400, 'VALIDATION_FAILED', 'newPassword size must be between 10 and 72; currentPassword must not be blank', undefined, undefined);
    expect(error.fieldErrors).toEqual({ newPassword: 'size must be between 10 and 72', currentPassword: 'must not be blank' });
  });
  it('is empty for other codes', () => {
    expect(new ApiError(422, 'RULE_VIOLATION', 'x y', undefined, undefined).fieldErrors).toEqual({});
  });
});

describe('describeError', () => {
  it('shows the server detail only for 409, 422 and 429', () => {
    expect(describeError(new ApiError(422, 'RULE_VIOLATION', 'Current password is wrong', undefined, undefined))).toBe('Current password is wrong');
    expect(describeError(new ApiError(400, 'BAD_REQUEST', 'Unreadable JSON', undefined, undefined))).toBe('Something went wrong. Try again.');
  });
  it('explains network, forbidden and server failures in plain words', () => {
    expect(describeError(new ApiError(0, undefined, undefined, undefined, undefined))).toMatch(/Cannot reach the server/);
    expect(describeError(new ApiError(403, undefined, undefined, undefined, undefined))).toMatch(/do not have access/);
    expect(describeError(new ApiError(500, 'INTERNAL_ERROR', 'boom', 'r', undefined))).toMatch(/Try again later/);
  });
});
