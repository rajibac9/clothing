import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { authApi, type LoginPayload } from "@/api/services/auth";
import { refreshAccessToken, registerSessionExpiredHandler } from "@/api/client";
import { setAccessToken } from "@/api/tokenStore";
import type { User } from "@/types/auth";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  login: (payload: LoginPayload) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Bootstraps a session from the HttpOnly refresh cookie on first load --
 * no access token survives a page reload (it's memory-only, see
 * api/tokenStore.ts), so every fresh page load calls
 * `POST /auth/token/refresh/` once: the cookie either yields a new
 * access token (session restored, silently) or 401s (genuinely logged
 * out). Either way the app never flashes protected content before
 * knowing which.
 *
 * Goes through `refreshAccessToken()` from api/client.ts -- the same
 * in-flight singleton the 401 interceptor uses -- rather than calling
 * `authApi.refresh()` directly, so that React 19 StrictMode's dev-only
 * double-invocation of this effect shares one real network call instead
 * of racing two. The refresh token rotates and is blacklisted on use
 * (SIMPLE_JWT's ROTATE_REFRESH_TOKENS + BLACKLIST_AFTER_ROTATION), so
 * two concurrent redemptions of the same cookie were a real bug: the
 * loser got rejected and could flip a genuinely-successful session to
 * "unauthenticated".
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<User | null>(null);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Even if the network call fails, the local session must still end.
    }
    setAccessToken(null);
    setUser(null);
    setStatus("unauthenticated");
  }, []);

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      setAccessToken(null);
      setUser(null);
      setStatus("unauthenticated");
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const access = await refreshAccessToken();
      if (!access) {
        if (!cancelled) setStatus("unauthenticated");
        return;
      }
      try {
        const me = await authApi.me();
        if (!cancelled) {
          setUser(me);
          setStatus("authenticated");
        }
      } catch {
        if (!cancelled) setStatus("unauthenticated");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (payload: LoginPayload) => {
    const result = await authApi.login(payload);
    setAccessToken(result.access);
    setUser(result.user);
    setStatus("authenticated");
  }, []);

  const value = useMemo(() => ({ status, user, login, logout }), [status, user, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
