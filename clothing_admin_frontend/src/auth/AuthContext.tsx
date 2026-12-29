import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { authApi, type LoginPayload } from "@/api/services/auth";
import { ApiError, refreshAccessToken, registerSessionExpiredHandler } from "@/api/client";
import { OPEN_SHOP_KEY } from "@/api/tenantStore";
import { setAccessToken } from "@/api/tokenStore";
import type { User } from "@/types/auth";

/** `unreachable`: we could not ask. The person may well be logged in. */
type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "unreachable";

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  login: (payload: LoginPayload) => Promise<void>;
  logout: () => Promise<void>;
  /** After `unreachable`. */
  retry: () => void;
}

const SIGNED_OUT = "erp.signedOut";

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
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Even if the network call fails, the local session must still end.
    }
    setAccessToken(null);
    // What the search box remembers names customers: not for the next person here.
    localStorage.removeItem("erp.recent");
    localStorage.removeItem(OPEN_SHOP_KEY);
    // The other tabs hear this and close too.
    localStorage.setItem(SIGNED_OUT, String(Date.now()));
    setUser(null);
    setStatus("unauthenticated");
  }, []);

  useEffect(() => {
    const end = () => {
      setAccessToken(null);
      setUser(null);
      setStatus("unauthenticated");
    };
    registerSessionExpiredHandler(end);
    // "storage" fires only in the tabs that did not do it.
    const heard = (e: StorageEvent) => e.key === SIGNED_OUT && end();
    window.addEventListener("storage", heard);
    return () => window.removeEventListener("storage", heard);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // A restart or a hiccup lasts a few seconds: ask three times before saying so.
      for (const wait of [0, 1000, 3000]) {
        if (wait) await new Promise((done) => window.setTimeout(done, wait));
        if (cancelled) return;
        try {
          const access = await refreshAccessToken();
          const me = access ? await authApi.me() : null;
          if (cancelled) return;
          setUser(me);
          setStatus(me ? "authenticated" : "unauthenticated");
          return;
        } catch (error) {
          if (error instanceof ApiError && [401, 403].includes(error.status)) {
            if (!cancelled) setStatus("unauthenticated");
            return;
          }
        }
      }
      if (!cancelled) setStatus("unreachable");
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const login = useCallback(async (payload: LoginPayload) => {
    const result = await authApi.login(payload);
    setAccessToken(result.access);
    setUser(result.user);
    setStatus("authenticated");
  }, []);

  const value = useMemo(() => ({ status, user, login, logout, retry }), [status, user, login, logout, retry]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
