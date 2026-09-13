import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse } from "@/types/api";
import type { Branch, Warehouse } from "@/types/org";

export const branchesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Branch>> {
    const res = await apiClient.get<PaginatedResponse<Branch>>("/branches/", { params });
    return res.data;
  },
};

export const warehousesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Warehouse>> {
    const res = await apiClient.get<PaginatedResponse<Warehouse>>("/warehouses/", { params });
    return res.data;
  },
};
