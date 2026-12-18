export const ALLOWED_USERS = ['Aslam', 'Hariz', 'Famidha', 'Sheik'] as const;
export type AllowedUser = (typeof ALLOWED_USERS)[number];

const SHARED_PASSWORD = '1234';
const AUTH_STORAGE_KEY = 'rdc_auth_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface AuthSession {
  user: AllowedUser;
  loginAt: number;
}

/**
 * Matches an input username (case-insensitive, trimmed) against ALLOWED_USERS
 * and returns the capitalized display name, or null if not allowed.
 */
export function normalizeAllowedUser(rawUsername: string): AllowedUser | null {
  const cleaned = rawUsername.trim().toLowerCase();
  if (!cleaned) return null;
  return (
    ALLOWED_USERS.find((u) => u.toLowerCase() === cleaned) ?? null
  );
}

/**
 * Reads the persisted session from localStorage and enforces the 7-day expiry.
 * Clears expired or malformed sessions automatically.
 */
export function getAuthSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<AuthSession> | null;
    if (
      !parsed ||
      typeof parsed.user !== 'string' ||
      typeof parsed.loginAt !== 'number' ||
      !Number.isFinite(parsed.loginAt)
    ) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }

    const matchedUser = normalizeAllowedUser(parsed.user);
    if (!matchedUser) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }

    const elapsed = Date.now() - parsed.loginAt;
    if (elapsed < 0 || elapsed >= SESSION_TTL_MS) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }

    return { user: matchedUser, loginAt: parsed.loginAt };
  } catch {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  }
}

export function loginUser(
  rawUsername: string,
  password: string
): { ok: true; session: AuthSession } | { ok: false; error: string } {
  const matchedUser = normalizeAllowedUser(rawUsername);
  if (!matchedUser) {
    return {
      ok: false,
      error: 'Unknown staff username. Please enter an authorized name.',
    };
  }

  if (password !== SHARED_PASSWORD) {
    return {
      ok: false,
      error: 'Incorrect password. Please try again.',
    };
  }

  const session: AuthSession = {
    user: matchedUser,
    loginAt: Date.now(),
  };

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  }

  return { ok: true, session };
}

export function logoutUser(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
}

