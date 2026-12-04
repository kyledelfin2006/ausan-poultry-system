/**
 * The one place the UI reads the current time, so tests can pin it (mirrors the backend's injected Clock).
 */
export const clock = {
  /** Milliseconds since the epoch. */
  now: (): number => Date.now(),
};

/** Longest delay setTimeout honours; a longer one fires immediately, so clamp to it. */
export const MAX_TIMEOUT_MS = 2_147_483_647;
