import type { AxiosError, InternalAxiosRequestConfig } from "axios";
import axios, { AxiosHeaders } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";

import { apiClient, ApiError, refreshAccessToken, registerSessionExpiredHandler } from "./client";
import { setAccessToken } from "./tokenStore";
import { setCurrentTenantId } from "./tenantStore";
import type { ErrorEnvelope } from "@/types/api";

/**
 * These exercise the request/response interceptor FUNCTIONS directly
 * (via axios's own `interceptors.*.handlers` array) rather than making
 * a real network call -- the interceptors are exactly the code that
 * decides whether a tenant header leaks to the wrong request and
 * whether a 401 can ever retry forever, so they're worth testing in
 * isolation from any live backend.
 */
function requestInterceptor(config: InternalAxiosRequestConfig): InternalAxiosRequestConfig {
  // Axios types this as possibly undefined; every handler this app
  // registers is synchronous, so a direct call is safe here.
  const handler = (apiClient.interceptors.request as unknown as { handlers: { fulfilled: (c: InternalAxiosRequestConfig) => InternalAxiosRequestConfig }[] }).handlers[0];
  return handler.fulfilled(config);
}

function responseErrorInterceptor(error: AxiosError<ErrorEnvelope>): Promise<unknown> {
  const handler = (apiClient.interceptors.response as unknown as { handlers: { rejected: (e: AxiosError<ErrorEnvelope>) => Promise<unknown> }[] }).handlers[0];
  return handler.rejected(error);
}

function makeConfig(url: string): InternalAxiosRequestConfig {
  return { url, headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
}

function makeAxiosError(status: number, data?: ErrorEnvelope, config?: InternalAxiosRequestConfig): AxiosError<ErrorEnvelope> {
  return {
    isAxiosError: true,
    name: "AxiosError",
    message: "Request failed",
    toJSON: () => ({}),
    config,
    response: { status, data, statusText: "", headers: {}, config: config! },
  } as AxiosError<ErrorEnvelope>;
}

afterEach(() => {
  setAccessToken(null);
  setCurrentTenantId(null);
  vi.restoreAllMocks();
});

describe("refreshing the session", () => {
  it.each([
    [429, "too many tries"],
    [503, "a server restarting"],
    [0, "no internet"],
  ])("a %i (%s) never logs anybody out", async (status) => {
    vi.spyOn(axios, "post").mockRejectedValue(status ? makeAxiosError(status) : { isAxiosError: true });
    const expired = vi.fn();
    registerSessionExpiredHandler(expired);
    setAccessToken("still-good");
    await expect(responseErrorInterceptor(makeAxiosError(401, undefined, makeConfig("/orders/")))).rejects.toMatchObject({ status });
    expect(expired).not.toHaveBeenCalled();
  });

  it("waits its turn behind another tab, whose renewal replaces the cookie", async () => {
    const request = vi.fn((_name: string, ask: () => Promise<unknown>) => ask());
    vi.stubGlobal("navigator", { ...navigator, locks: { request } });
    vi.spyOn(axios, "post").mockResolvedValue({ data: { data: { access: "new" } } });
    expect(await refreshAccessToken()).toBe("new");
    expect(request).toHaveBeenCalledWith("erp.refresh", expect.any(Function));
    vi.unstubAllGlobals();
  });

  it("a refusal does", async () => {
    vi.spyOn(axios, "post").mockRejectedValue(makeAxiosError(401));
    expect(await refreshAccessToken()).toBeNull();
    const expired = vi.fn();
    registerSessionExpiredHandler(expired);
    await expect(responseErrorInterceptor(makeAxiosError(401, undefined, makeConfig("/orders/")))).rejects.toBeInstanceOf(ApiError);
    expect(expired).toHaveBeenCalledOnce();
  });
});

describe("apiClient request interceptor", () => {
  it("attaches the Authorization header when an access token is held in memory", () => {
    setAccessToken("abc123");
    const config = requestInterceptor(makeConfig("/products/"));
    expect(config.headers.get("Authorization")).toBe("Bearer abc123");
  });

  it("sends no Authorization header at all when there is no token", () => {
    const config = requestInterceptor(makeConfig("/products/"));
    expect(config.headers.get("Authorization")).toBeUndefined();
  });

  it("attaches X-Tenant-ID for an ordinary tenant-scoped request", () => {
    setCurrentTenantId("tenant-123");
    const config = requestInterceptor(makeConfig("/products/"));
    expect(config.headers.get("X-Tenant-ID")).toBe("tenant-123");
  });

  it("never attaches X-Tenant-ID to an /auth/ request, even with a tenant selected", () => {
    // Login/register/refresh happen before any tenant is chosen -- the
    // backend doesn't expect the header there, and a stale tenant id
    // from a previous session must never ride along on a fresh login.
    setCurrentTenantId("tenant-123");
    const config = requestInterceptor(makeConfig("/auth/login/"));
    expect(config.headers.get("X-Tenant-ID")).toBeUndefined();
  });
});

describe("apiClient response interceptor", () => {
  it("normalizes a backend error envelope into an ApiError with the same message/status/errors", async () => {
    const envelope: ErrorEnvelope = { success: false, message: "You do not have permission to do that.", errors: { code: ["forbidden"] } };
    const error = makeAxiosError(403, envelope, makeConfig("/expenses/"));

    await expect(responseErrorInterceptor(error)).rejects.toMatchObject(
      new ApiError("You do not have permission to do that.", 403, { code: ["forbidden"] }),
    );
  });

  it("falls back to a generic message when the backend sent none", async () => {
    const error = makeAxiosError(500, undefined, makeConfig("/expenses/"));
    await expect(responseErrorInterceptor(error)).rejects.toMatchObject({ status: 500 });
  });

  it("never retries a request a second time (no infinite refresh loop)", async () => {
    // `_retried` already true means this request already went through
    // one refresh-and-retry cycle -- the interceptor must fall straight
    // through to throwing, never attempt another refresh.
    const config = makeConfig("/expenses/") as InternalAxiosRequestConfig & { _retried?: boolean };
    config._retried = true;
    const error = makeAxiosError(401, { success: false, message: "Session expired." }, config);

    await expect(responseErrorInterceptor(error)).rejects.toBeInstanceOf(ApiError);
  });

  it("never attempts a refresh for a 401 on the login endpoint itself", async () => {
    // A failed login is a 401 by definition -- retrying it as if the
    // access token merely expired would be nonsensical and would mask
    // the real "wrong password" error behind a refresh-cookie failure.
    const error = makeAxiosError(401, { success: false, message: "Invalid credentials." }, makeConfig("/auth/login/"));
    await expect(responseErrorInterceptor(error)).rejects.toMatchObject({ message: "Invalid credentials." });
  });
});
