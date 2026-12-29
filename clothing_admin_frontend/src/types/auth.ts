export interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  email_verified: boolean;
  /** Runs the platform. Decides which screens open; the server checks every request itself. */
  is_platform_admin: boolean;
  created_at: string;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  legal_name: string;
  email: string;
  phone: string;
  logo: string | null;
  country: string;
  timezone: string;
  currency: string;
  status?: string;
}

/** GET /tenants/current/ -- the one-call RBAC bootstrap (Phase 04 spec
 * section 49): tenant + role + effective permission codes together, so
 * the frontend never computes authorization itself. */
export interface TenantContextResponse {
  tenant: Tenant;
  role: string;
  membership_status: string | null;
  roles: string[];
  permissions: string[];
}

export interface TenantMembership {
  id: number;
  tenant: Tenant;
}
