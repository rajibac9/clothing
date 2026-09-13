import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse } from "@/types/api";
import type { SalesReturn } from "@/types/returns";

export const returnsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<SalesReturn>> {
    const res = await apiClient.get<PaginatedResponse<SalesReturn>>("/returns/", { params });
    return res.data;
  },
};
