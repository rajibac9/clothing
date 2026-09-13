import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse } from "@/types/api";
import type { LoyaltyAccount, Promotion } from "@/types/promotions";

export const promotionsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Promotion>> {
    const res = await apiClient.get<PaginatedResponse<Promotion>>("/promotions/", { params });
    return res.data;
  },
};

export const loyaltyApi = {
  async listAccounts(params?: ListParams): Promise<PaginatedResponse<LoyaltyAccount>> {
    const res = await apiClient.get<PaginatedResponse<LoyaltyAccount>>("/loyalty/accounts/", { params });
    return res.data;
  },
};
