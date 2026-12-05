/**
 * Holds the bearer token in sessionStorage (cleared when the tab closes; never localStorage).
 * The token lasts 8 hours and cannot be refreshed, so expiry always means signing in again.
 */
import { clock } from '@/lib/clock';

const KEY = 'ausan.session';

/** Why the session ended, shown on the sign-in page. */
export type EndReason = 'signed-out' | 'expired' | 'password-changed' | 'demo-reset' | 'demo-cleared';

export interface StoredSession {
  token: string;
  /** ISO instant from the login response. */
  expiresAt: string;
}

type Listener = (reason: EndReason | null) => void;
const listeners = new Set<Listener>();

function read(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    // A token past its expiry is useless; drop it instead of sending it.
    if (!parsed.token || Date.parse(parsed.expiresAt) <= clock.now()) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const tokenStore = {
  /** The current session, or null when signed out or expired. */
  get: read,

  /** Stores a new session after sign-in. */
  set(session: StoredSession): void {
    sessionStorage.setItem(KEY, JSON.stringify(session));
    listeners.forEach((l) => l(null));
  },

  /** Ends the session locally; listeners learn why. Safe to call when already signed out. */
  clear(reason: EndReason): void {
    const had = sessionStorage.getItem(KEY) !== null;
    sessionStorage.removeItem(KEY);
    if (had) listeners.forEach((l) => l(reason));
  },

  /** Subscribes to sign-in (null) and sign-out (reason) events. */
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
