import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { branchesApi } from "@/api/services/org";
import { tenantsApi } from "@/api/services/tenants";
import { setCurrentBranchId, setCurrentTenantId } from "@/api/tenantStore";
import { useAuth } from "@/auth/AuthContext";
import type { Branch } from "@/types/org";
import type { Tenant, TenantContextResponse } from "@/types/auth";

const LAST_TENANT_KEY = "erp.lastTenantId";

interface TenantContextValue {
  status: "loading" | "ready" | "error" | "none";
  tenants: Tenant[];
  tenant: Tenant | null;
  role: string | null;
  roles: string[];
  permissions: string[];
  branch: Branch | null;
  branches: Branch[];
  switchTenant: (tenantId: string) => void;
  switchBranch: (branchId: string | null) => void;
  refresh: () => Promise<void>;
}

const TenantContext = createContext<TenantContextValue | null>(null);

/**
 * Owns tenant selection, the RBAC bootstrap (role + permission codes),
 * and the branch filter -- everything downstream (sidebar, routes,
 * dashboard, every feature module) reads from here rather than calling
 * `/tenants/current/` itself. Never the source of authorization: this
 * only shapes what the UI shows. Every real read/write still goes
 * through the backend, which re-validates tenant membership and
 * permission on every single request (Development Rule: frontend
 * permissions are UX, backend is authority).
 */
export function TenantProvider({ children }: { children: ReactNode }) {
  const { status: authStatus } = useAuth();
  const queryClient = useQueryClient();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [context, setContext] = useState<TenantContextResponse | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<string | null>(null);
  const [status, setStatus] = useState<TenantContextValue["status"]>("loading");

  const loadForTenant = useCallback(async (tenantId: string, opened = false) => {
    setCurrentTenantId(tenantId);
    localStorage.setItem(LAST_TENANT_KEY, tenantId);
    try {
      const [ctx, branchPage] = await Promise.all([
        tenantsApi.current(),
        branchesApi.list({ page_size: 100 }),
      ]);
      setContext(ctx);
      setBranches(branchPage.results);
      // Query keys don't name the shop. The pages are off screen by now, so
      // nothing of the last shop can be shown, or saved, into this one.
      if (opened) queryClient.clear();
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [queryClient]);

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    (async () => {
      setStatus("loading");
      const mine = await tenantsApi.listMine().catch(() => []);
      setTenants(mine);
      if (mine.length === 0) {
        setStatus("none");
        return;
      }
      const remembered = localStorage.getItem(LAST_TENANT_KEY);
      // A platform admin's shop may be further down than the first page of the list.
      const last = remembered && (mine.find((t) => t.id === remembered) ?? (await tenantsApi.get(remembered).catch(() => null)));
      await loadForTenant((last || mine[0]).id, true);
    })();
  }, [authStatus, loadForTenant]);

  const switchTenant = useCallback(
    (tenantId: string) => {
      setBranchId(null);
      setCurrentBranchId(null);
      setStatus("loading");
      void loadForTenant(tenantId, true);
    },
    [loadForTenant],
  );

  const switchBranch = useCallback((id: string | null) => {
    setBranchId(id);
    setCurrentBranchId(id);
  }, []);

  const refresh = useCallback(async () => {
    if (context?.tenant.id) await loadForTenant(context.tenant.id);
  }, [context, loadForTenant]);

  const value = useMemo<TenantContextValue>(
    () => ({
      status,
      tenants,
      tenant: context?.tenant ?? null,
      role: context?.role ?? null,
      roles: context?.roles ?? [],
      permissions: context?.permissions ?? [],
      branch: branches.find((b) => b.id === branchId) ?? null,
      branches,
      switchTenant,
      switchBranch,
      refresh,
    }),
    [status, tenants, context, branches, branchId, switchTenant, switchBranch, refresh],
  );

  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant(): TenantContextValue {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant must be used within TenantProvider");
  return ctx;
}
