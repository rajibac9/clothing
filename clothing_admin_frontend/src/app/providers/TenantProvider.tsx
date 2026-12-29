import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { branchesApi } from "@/api/services/org";
import { tenantsApi } from "@/api/services/tenants";
import { OPEN_SHOP_KEY, setCurrentTenantId } from "@/api/tenantStore";
import { useAuth } from "@/auth/AuthContext";
import type { Branch } from "@/types/org";
import type { Tenant, TenantContextResponse } from "@/types/auth";

const LAST_TENANT_KEY = "erp.lastTenantId";
const isPaused = (t: Tenant) => t.status === "suspended" || t.status === "inactive";

interface TenantContextValue {
  /** `paused`: the platform closed their shop. `unchosen`: a platform admin who has not opened one. */
  status: "loading" | "ready" | "error" | "none" | "paused" | "unchosen";
  isPlatformAdmin: boolean;
  tenants: Tenant[];
  tenant: Tenant | null;
  role: string | null;
  roles: string[];
  permissions: string[];
  branches: Branch[];
  switchTenant: (tenantId: string) => void;
  /** After `error`. */
  retry: () => void;
  refresh: () => Promise<void>;
}

const TenantContext = createContext<TenantContextValue | null>(null);

/**
 * Owns tenant selection, the RBAC bootstrap (role + permission codes),
 * and the list of branches -- everything downstream (sidebar, routes,
 * dashboard, every feature module) reads from here rather than calling
 * `/tenants/current/` itself. Never the source of authorization: this
 * only shapes what the UI shows. Every real read/write still goes
 * through the backend, which re-validates tenant membership and
 * permission on every single request (Development Rule: frontend
 * permissions are UX, backend is authority).
 *
 * It exists only inside `/app`: on the platform's own pages no shop is open.
 */
export function TenantProvider({ children }: { children: ReactNode }) {
  const { status: authStatus, user } = useAuth();
  const isPlatformAdmin = user?.is_platform_admin ?? false;
  const remember = isPlatformAdmin ? OPEN_SHOP_KEY : LAST_TENANT_KEY;
  const queryClient = useQueryClient();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [context, setContext] = useState<TenantContextResponse | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<TenantContextValue["status"]>("loading");

  // Only the newest opening counts. An older one that answers late would empty
  // the memory under a page that is already waiting for its own answers.
  const turn = useRef(0);

  const loadForTenant = useCallback(async (tenantId: string, opened = false) => {
    const mine = ++turn.current;
    setCurrentTenantId(tenantId);
    localStorage.setItem(remember, tenantId);
    try {
      const [ctx, branchPage] = await Promise.all([
        tenantsApi.current(),
        branchesApi.list({ page_size: 100 }),
      ]);
      if (mine !== turn.current) return;
      setContext(ctx);
      setBranches(branchPage.results);
      // Query keys don't name the shop. The pages are off screen by now, so
      // nothing of the last shop can be shown, or saved, into this one.
      if (opened) queryClient.clear();
      setStatus("ready");
    } catch {
      if (mine === turn.current) setStatus("error");
    }
  }, [queryClient, remember]);

  // Outside a shop, no request may name one.
  useEffect(() => () => setCurrentTenantId(null), []);

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    const started = ++turn.current;
    void (async () => {
      setStatus("loading");
      const remembered = localStorage.getItem(remember);
      if (isPlatformAdmin) {
        // All shops are theirs to open, so none is opened by itself.
        if (remembered) await loadForTenant(remembered, true);
        else setStatus("unchosen");
        return;
      }
      // Not being able to ask is not the same as having no shop.
      const mine = await tenantsApi.listMine().catch(() => null);
      if (started !== turn.current) return;
      if (!mine) {
        setStatus("error");
        return;
      }
      setTenants(mine);
      if (mine.length === 0) {
        setStatus("none");
        return;
      }
      const open = mine.filter((t) => !isPaused(t));
      if (open.length === 0) {
        setStatus("paused");
        return;
      }
      await loadForTenant((open.find((t) => t.id === remembered) ?? open[0]).id, true);
    })();
    return () => {
      turn.current++;
    };
  }, [authStatus, loadForTenant, attempt, isPlatformAdmin, remember]);

  const switchTenant = useCallback(
    (tenantId: string) => {
      setStatus("loading");
      void loadForTenant(tenantId, true);
    },
    [loadForTenant],
  );

  const retry = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  const refresh = useCallback(async () => {
    if (context?.tenant.id) await loadForTenant(context.tenant.id);
  }, [context, loadForTenant]);

  const value = useMemo<TenantContextValue>(
    () => ({
      status,
      isPlatformAdmin,
      tenants,
      tenant: context?.tenant ?? null,
      role: context?.role ?? null,
      roles: context?.roles ?? [],
      permissions: context?.permissions ?? [],
      branches,
      switchTenant,
      retry,
      refresh,
    }),
    [status, isPlatformAdmin, tenants, context, branches, switchTenant, retry, refresh],
  );

  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant(): TenantContextValue {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant must be used within TenantProvider");
  return ctx;
}
