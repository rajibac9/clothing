export interface Permission {
  code: string;
  name: string;
  description: string;
  module: string;
  resource: string;
  action: string;
}

export interface Role {
  id: number;
  name: string;
  code: string;
  description: string;
  is_system: boolean;
  is_custom: boolean;
  is_active: boolean;
  permission_codes: string[];
  created_at: string;
  updated_at: string;
}

export interface RoleInput {
  name?: string;
  code?: string;
  description?: string;
  permission_codes?: string[];
}

export interface TenantMember {
  id: number;
  user: { id: string; email: string; first_name: string; last_name: string };
  role: string;
  rbac_roles: string[];
  status: string;
  joined_at: string;
}
