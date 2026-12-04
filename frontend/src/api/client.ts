/**
 * The one API client. It adds the bearer token, turns every failure into an ApiError, and signs out on any 401
 * except a failed login (docs/api/integration-guide.md §2-3).
 */
import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from './schema';
import { ApiError, toApiError } from './errors';
import { tokenStore } from '@/auth/tokenStore';

const auth: Middleware = {
  onRequest({ request }) {
    const session = tokenStore.get();
    if (session) request.headers.set('Authorization', `Bearer ${session.token}`);
    return request;
  },
  onResponse({ request, response }) {
    // Login answers 401 for a wrong password; that is a form error, not a lost session.
    if (response.status === 401 && !new URL(request.url).pathname.endsWith('/api/auth/login')) {
      tokenStore.clear('expired');
    }
    return response;
  },
};

/** Typed client generated from docs/api/openapi.json. Prefer `call()` so errors are uniform. */
export const api = createClient<paths>({
  baseUrl: typeof window === 'undefined' ? 'http://localhost' : window.location.origin,
  // Look fetch up on each call rather than capturing it once, so test interceptors installed later apply.
  fetch: (request) => globalThis.fetch(request),
});
api.use(auth);

/**
 * Awaits an openapi-fetch call and returns its data, or throws ApiError.
 * A network failure becomes ApiError with status 0.
 */
export async function call<T>(request: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  let result: { data?: T; error?: unknown; response: Response };
  try {
    result = await request;
  } catch {
    throw new ApiError(0, undefined, undefined, undefined, undefined);
  }
  if (!result.response.ok) throw toApiError(result.response, result.error);
  return result.data as T;
}
