import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { Branch, BranchInput, Warehouse, WarehouseInput } from "@/types/org";

export const branchesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Branch>> {
    const res = await apiClient.get<PaginatedResponse<Branch>>("/branches/", { params });
    return res.data;
  },
  async create(input: BranchInput & { name: string }): Promise<Branch> {
    const res = await apiClient.post<SuccessEnvelope<Branch>>("/branches/", input);
    return res.data.data;
  },
  async update(id: string, input: BranchInput): Promise<Branch> {
    const res = await apiClient.patch<SuccessEnvelope<Branch>>(`/branches/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/branches/${id}/`);
  },
};

export const warehousesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Warehouse>> {
    const res = await apiClient.get<PaginatedResponse<Warehouse>>("/warehouses/", { params });
    return res.data;
  },
  async create(input: WarehouseInput & { name: string }): Promise<Warehouse> {
    const res = await apiClient.post<SuccessEnvelope<Warehouse>>("/warehouses/", input);
    return res.data.data;
  },
  async update(id: string, input: WarehouseInput): Promise<Warehouse> {
    const res = await apiClient.patch<SuccessEnvelope<Warehouse>>(`/warehouses/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/warehouses/${id}/`);
  },
};
