import { apiClient } from "@/api/client";
import type { PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { Permission, Role, RoleInput, TenantMember } from "@/types/roles";

export const permissionsApi = {
  /** Unpaginated, no envelope -- generics.ListAPIView with
   * pagination_class = None (apps.roles.views.PermissionListView's own
   * docstring: the whole catalog in one response, for a role-builder
   * UI to group by module). A bare JSON array, not {success,...}. */
  async list(): Promise<Permission[]> {
    const res = await apiClient.get<Permission[]>("/permissions/");
    return res.data;
  },
};

export const rolesApi = {
  async list(): Promise<PaginatedResponse<Role>> {
    const res = await apiClient.get<PaginatedResponse<Role>>("/roles/");
    return res.data;
  },
  async create(input: RoleInput & { name: string }): Promise<Role> {
    const res = await apiClient.post<SuccessEnvelope<Role>>("/roles/", input);
    return res.data.data;
  },
  async update(id: number, input: RoleInput): Promise<Role> {
    const res = await apiClient.patch<SuccessEnvelope<Role>>(`/roles/${id}/`, input);
    return res.data.data;
  },
  /** DELETE deactivates (RoleService.deactivate_role) -- never a hard delete. */
  async deactivate(id: number): Promise<void> {
    await apiClient.delete(`/roles/${id}/`);
  },
};

export const membershipsApi = {
  async list(tenantId: string): Promise<PaginatedResponse<TenantMember>> {
    const res = await apiClient.get<PaginatedResponse<TenantMember>>(`/tenants/${tenantId}/members/`);
    return res.data;
  },
  async assignRole(tenantId: string, membershipId: number, roleCode: string): Promise<void> {
    await apiClient.patch(`/tenants/${tenantId}/members/${membershipId}/roles/`, { action: "assign", role_code: roleCode });
  },
  async removeRole(tenantId: string, membershipId: number, roleCode: string): Promise<void> {
    await apiClient.patch(`/tenants/${tenantId}/members/${membershipId}/roles/`, { action: "remove", role_code: roleCode });
  },
};
