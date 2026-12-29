import { apiClient } from "@/api/client";
import type { PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { Tenant, TenantContextResponse } from "@/types/auth";

export const tenantsApi = {
  /** Every tenant the authenticated user holds an ACTIVE membership in
   * -- powers the business switcher (spec section 9). */
  async listMine(): Promise<Tenant[]> {
    const res = await apiClient.get<PaginatedResponse<Tenant>>("/tenants/");
    return res.data.results;
  },

  async get(id: string): Promise<Tenant> {
    const res = await apiClient.get<SuccessEnvelope<Tenant>>(`/tenants/${id}/`);
    return res.data.data;
  },

  /** Resolves the tenant named by the current X-Tenant-ID header, plus
   * the caller's role and effective permission codes in it -- the RBAC
   * bootstrap call made once per tenant switch. */
  async current(): Promise<TenantContextResponse> {
    const res = await apiClient.get<SuccessEnvelope<TenantContextResponse>>("/tenants/current/");
    return res.data.data;
  },
};
