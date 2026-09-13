import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { PurchaseOrder } from "@/types/purchasing";

export const purchasingApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<PurchaseOrder>> {
    const res = await apiClient.get<PaginatedResponse<PurchaseOrder>>("/purchase-orders/", { params });
    return res.data;
  },
  async get(id: string): Promise<PurchaseOrder> {
    const res = await apiClient.get<SuccessEnvelope<PurchaseOrder>>(`/purchase-orders/${id}/`);
    return res.data.data;
  },
};
