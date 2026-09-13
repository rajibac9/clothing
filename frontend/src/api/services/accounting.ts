import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { Account } from "@/types/accounting";

export const accountingApi = {
  async listAccounts(params?: ListParams): Promise<PaginatedResponse<Account>> {
    const res = await apiClient.get<PaginatedResponse<Account>>("/accounting/accounts/", { params });
    return res.data;
  },
  async trialBalance(): Promise<unknown> {
    const res = await apiClient.get<SuccessEnvelope<unknown>>("/accounting/reports/trial-balance/");
    return res.data.data;
  },
  async profitAndLoss(): Promise<unknown> {
    const res = await apiClient.get<SuccessEnvelope<unknown>>("/accounting/reports/profit-loss/");
    return res.data.data;
  },
};
