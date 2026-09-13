import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { SalesOrder } from "@/types/sales";

export const salesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<SalesOrder>> {
    const res = await apiClient.get<PaginatedResponse<SalesOrder>>("/sales-orders/", { params });
    return res.data;
  },
  async get(id: string): Promise<SalesOrder> {
    const res = await apiClient.get<SuccessEnvelope<SalesOrder>>(`/sales-orders/${id}/`);
    return res.data.data;
  },
};
