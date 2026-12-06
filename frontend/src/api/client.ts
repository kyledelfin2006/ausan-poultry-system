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

/**
 * Fetches an authenticated file and saves it with the server's suggested name. Reading a streamed body can fail after
 * the response starts, so a network failure is surfaced to the caller instead of saving a partial file.
 */
export async function downloadFile(path: string, query: Record<string, string | undefined>): Promise<void> {
  const url = new URL(path, window.location.origin);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) url.searchParams.set(key, value);
  }
  const session = tokenStore.get();
  let response: Response;
  try {
    response = await globalThis.fetch(url, {
      headers: session ? { Authorization: 'Bearer ' + session.token } : undefined,
    });
  } catch {
    throw new ApiError(0, undefined, undefined, undefined, undefined);
  }
  if (response.status === 401) tokenStore.clear('expired');
  if (!response.ok) {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = undefined;
    }
    throw toApiError(response, body);
  }

  let blob: Blob;
  try {
    blob = await response.blob();
  } catch {
    throw new ApiError(0, undefined, undefined, undefined, undefined);
  }
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const plainName = disposition.match(/filename="?([^";]+)"?/i)?.[1];
  let name = plainName ?? 'download.csv';
  if (encodedName) {
    try {
      name = decodeURIComponent(encodedName);
    } catch {
      // Keep the plain filename if a server sends malformed percent-encoding.
    }
  }
  name = name.replace(/[\\/]/g, '_');
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}
