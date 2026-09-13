import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse } from "@/types/api";
import type { Employee } from "@/types/employees";

export const employeesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Employee>> {
    const res = await apiClient.get<PaginatedResponse<Employee>>("/employees/", { params });
    return res.data;
  },
};
