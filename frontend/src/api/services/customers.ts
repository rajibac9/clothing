import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { Customer, Supplier } from "@/types/customers";

export const customersApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Customer>> {
    const res = await apiClient.get<PaginatedResponse<Customer>>("/customers/", { params });
    return res.data;
  },
  async get(id: string): Promise<Customer> {
    const res = await apiClient.get<SuccessEnvelope<Customer>>(`/customers/${id}/`);
    return res.data.data;
  },
};

export const suppliersApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Supplier>> {
    const res = await apiClient.get<PaginatedResponse<Supplier>>("/suppliers/", { params });
    return res.data;
  },
  async get(id: string): Promise<Supplier> {
    const res = await apiClient.get<SuccessEnvelope<Supplier>>(`/suppliers/${id}/`);
    return res.data.data;
  },
};
