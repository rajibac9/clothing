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
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [context, setContext] = useState<TenantContextResponse | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<string | null>(null);
  const [status, setStatus] = useState<TenantContextValue["status"]>("loading");

  const loadForTenant = useCallback(async (tenantId: string) => {
    setCurrentTenantId(tenantId);
    localStorage.setItem(LAST_TENANT_KEY, tenantId);
    try {
      const [ctx, branchPage] = await Promise.all([
        tenantsApi.current(),
        branchesApi.list({ page_size: 100 }),
      ]);
      setContext(ctx);
      setBranches(branchPage.results);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, []);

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
      const initial = mine.find((t) => t.id === remembered) ?? mine[0];
      await loadForTenant(initial.id);
    })();
  }, [authStatus, loadForTenant]);

  const switchTenant = useCallback(
    (tenantId: string) => {
      setBranchId(null);
      setCurrentBranchId(null);
      void loadForTenant(tenantId);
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
