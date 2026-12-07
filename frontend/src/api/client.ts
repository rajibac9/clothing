import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from "axios";

import { getAccessToken, setAccessToken } from "./tokenStore";
import { getCurrentTenantId } from "./tenantStore";
import type { ErrorEnvelope } from "@/types/api";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1";

/**
 * Normalized shape every service/hook in this app catches -- never a raw
 * AxiosError. Mirrors common.exceptions.handlers.custom_exception_handler's
 * own envelope so a 422 field error and a 500 both come out the same
 * shape on the frontend.
 */
export class ApiError extends Error {
  status: number;
  errors: ErrorEnvelope["errors"];

  constructor(message: string, status: number, errors?: ErrorEnvelope["errors"]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors ?? null;
  }
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30_000,
  // The refresh token travels as an HttpOnly cookie the browser attaches
  // itself; this is what makes that possible cross-origin in dev.
  withCredentials: true,
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getAccessToken();
  if (token) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }
  const tenantId = getCurrentTenantId();
  // Never sent for the auth endpoints themselves (register/login/refresh)
  // -- there is no tenant yet at that point, and the backend doesn't
  // expect the header there either.
  if (tenantId && !config.url?.startsWith("/auth/")) {
    config.headers.set("X-Tenant-ID", tenantId);
  }
  return config;
});

// --- 401 handling: a single in-flight refresh shared by every request
// that arrives while it's pending, so five concurrent 401s never fire
// five refresh calls (and never each try to set a new cookie at once). ---
let refreshPromise: Promise<string | null> | null = null;

/** Exported so AuthProvider's own mount-time bootstrap (see
 * auth/AuthContext.tsx) shares this exact singleton instead of calling
 * `/auth/token/refresh/` through a separate path -- React 19 StrictMode
 * double-invokes effects in dev, and two concurrent refresh calls
 * racing for the same rotate-and-blacklist-on-use refresh token would
 * otherwise have a real chance of the second one losing the race
 * against the first's blacklist and forcing a spurious logout. */
export async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post<{ success: boolean; data: { access: string } }>(
        `${API_BASE_URL}/auth/token/refresh/`,
        {},
        { withCredentials: true },
      )
      .then((res) => {
        const token = res.data.data.access;
        setAccessToken(token);
        return token;
      })
      .catch(() => {
        setAccessToken(null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

/** Set by AuthProvider so the client can force a logout/redirect without
 * importing React Router (kept a one-way dependency: api -> app, never
 * the reverse). */
let onSessionExpired: (() => void) | null = null;
export function registerSessionExpiredHandler(handler: () => void): void {
  onSessionExpired = handler;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ErrorEnvelope>) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
    const status = error.response?.status;
    const isAuthEndpoint = original?.url?.includes("/auth/login") || original?.url?.includes("/auth/token/refresh");

    if (status === 401 && original && !original._retried && !isAuthEndpoint) {
      original._retried = true;
      const newToken = await refreshAccessToken();
      if (newToken) {
        original.headers.set("Authorization", `Bearer ${newToken}`);
        return apiClient(original);
      }
      onSessionExpired?.();
    }

    const data = error.response?.data;
    const message = data?.message || error.message || "Something went wrong. Please try again.";
    throw new ApiError(message, status ?? 0, data?.errors ?? null);
  },
);
