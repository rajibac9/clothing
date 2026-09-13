import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse } from "@/types/api";
import type { Expense } from "@/types/expenses";

export const expensesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Expense>> {
    const res = await apiClient.get<PaginatedResponse<Expense>>("/expenses/", { params });
    return res.data;
  },
};
