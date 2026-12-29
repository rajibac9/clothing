/**
 * The access token lives in memory ONLY -- never localStorage,
 * sessionStorage, or a cookie JS can read. This mirrors the backend's
 * own transport decision exactly (apps/accounts/cookies.py's docstring):
 * anything JS-readable is exposed to any XSS on the page, so the one
 * long-lived credential (the refresh token) is an HttpOnly cookie the
 * browser attaches automatically, and the short-lived access token is
 * held here, gone the moment the tab is closed or reloaded.
 *
 * A reload re-authenticates via `POST /auth/token/refresh/`, which reads
 * the refresh cookie the browser already sent -- see
 * app/providers/AuthProvider.tsx's bootstrap effect.
 */
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}
