import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type {
  Customer,
  Supplier,
  SupplierAddress,
  SupplierAddressInput,
  SupplierContact,
  SupplierContactInput,
  SupplierInput,
  SupplierProduct,
  SupplierProductInput,
} from "@/types/customers";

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
  async create(input: SupplierInput & { name: string }): Promise<Supplier> {
    const res = await apiClient.post<SuccessEnvelope<Supplier>>("/suppliers/", input);
    return res.data.data;
  },
  async update(id: string, input: SupplierInput): Promise<Supplier> {
    const res = await apiClient.patch<SuccessEnvelope<Supplier>>(`/suppliers/${id}/`, input);
    return res.data.data;
  },
  /** DELETE archives -- never a hard delete (Supplier spec section 37). */
  async archive(id: string): Promise<void> {
    await apiClient.delete(`/suppliers/${id}/`);
  },
  async activate(id: string): Promise<Supplier> {
    const res = await apiClient.post<SuccessEnvelope<Supplier>>(`/suppliers/${id}/activate/`);
    return res.data.data;
  },
  async deactivate(id: string): Promise<Supplier> {
    const res = await apiClient.post<SuccessEnvelope<Supplier>>(`/suppliers/${id}/deactivate/`);
    return res.data.data;
  },
  async suspend(id: string): Promise<Supplier> {
    const res = await apiClient.post<SuccessEnvelope<Supplier>>(`/suppliers/${id}/suspend/`);
    return res.data.data;
  },
  async addContact(supplierId: string, input: SupplierContactInput & { first_name: string }): Promise<SupplierContact> {
    const res = await apiClient.post<SuccessEnvelope<SupplierContact>>(`/suppliers/${supplierId}/contacts/`, input);
    return res.data.data;
  },
  async addAddress(supplierId: string, input: SupplierAddressInput): Promise<SupplierAddress> {
    const res = await apiClient.post<SuccessEnvelope<SupplierAddress>>(`/suppliers/${supplierId}/addresses/`, input);
    return res.data.data;
  },
};

export const supplierContactsApi = {
  async update(id: number, input: SupplierContactInput): Promise<SupplierContact> {
    const res = await apiClient.patch<SuccessEnvelope<SupplierContact>>(`/supplier-contacts/${id}/`, input);
    return res.data.data;
  },
  /** DELETE deactivates, never a hard delete. */
  async remove(id: number): Promise<void> {
    await apiClient.delete(`/supplier-contacts/${id}/`);
  },
};

export const supplierAddressesApi = {
  async update(id: number, input: SupplierAddressInput): Promise<SupplierAddress> {
    const res = await apiClient.patch<SuccessEnvelope<SupplierAddress>>(`/supplier-addresses/${id}/`, input);
    return res.data.data;
  },
  async remove(id: number): Promise<void> {
    await apiClient.delete(`/supplier-addresses/${id}/`);
  },
};

export const supplierProductsApi = {
  async list(params?: ListParams & { supplier?: string; product?: string }): Promise<PaginatedResponse<SupplierProduct>> {
    const res = await apiClient.get<PaginatedResponse<SupplierProduct>>("/supplier-products/", { params });
    return res.data;
  },
  async create(input: SupplierProductInput): Promise<SupplierProduct> {
    const res = await apiClient.post<SuccessEnvelope<SupplierProduct>>("/supplier-products/", input);
    return res.data.data;
  },
  async update(id: string, input: SupplierProductInput): Promise<SupplierProduct> {
    const res = await apiClient.patch<SuccessEnvelope<SupplierProduct>>(`/supplier-products/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/supplier-products/${id}/`);
  },
};
