import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { Brand, Category, Product, ProductCreateInput, Unit } from "@/types/products";

export const productsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Product>> {
    const res = await apiClient.get<PaginatedResponse<Product>>("/products/", { params });
    return res.data;
  },
  async get(id: string): Promise<Product> {
    const res = await apiClient.get<SuccessEnvelope<Product>>(`/products/${id}/`);
    return res.data.data;
  },
  async create(payload: ProductCreateInput): Promise<Product> {
    const res = await apiClient.post<SuccessEnvelope<Product>>("/products/", payload);
    return res.data.data;
  },
  async update(id: string, payload: Partial<ProductCreateInput>): Promise<Product> {
    const res = await apiClient.patch<SuccessEnvelope<Product>>(`/products/${id}/`, payload);
    return res.data.data;
  },
  async activate(id: string): Promise<Product> {
    const res = await apiClient.post<SuccessEnvelope<Product>>(`/products/${id}/activate/`);
    return res.data.data;
  },
  async deactivate(id: string): Promise<Product> {
    const res = await apiClient.post<SuccessEnvelope<Product>>(`/products/${id}/deactivate/`);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/products/${id}/`);
  },
};

export const categoriesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Category>> {
    const res = await apiClient.get<PaginatedResponse<Category>>("/categories/", { params });
    return res.data;
  },
  async create(payload: { name: string; description?: string; parent_id?: string | null }): Promise<Category> {
    const res = await apiClient.post<SuccessEnvelope<Category>>("/categories/", payload);
    return res.data.data;
  },
  async update(id: string, payload: Partial<{ name: string; description: string; is_active: boolean }>): Promise<Category> {
    const res = await apiClient.patch<SuccessEnvelope<Category>>(`/categories/${id}/`, payload);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/categories/${id}/`);
  },
};

export const brandsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Brand>> {
    const res = await apiClient.get<PaginatedResponse<Brand>>("/brands/", { params });
    return res.data;
  },
  async create(payload: { name: string; description?: string }): Promise<Brand> {
    const res = await apiClient.post<SuccessEnvelope<Brand>>("/brands/", payload);
    return res.data.data;
  },
  async update(id: string, payload: Partial<{ name: string; description: string; is_active: boolean }>): Promise<Brand> {
    const res = await apiClient.patch<SuccessEnvelope<Brand>>(`/brands/${id}/`, payload);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/brands/${id}/`);
  },
};

export const unitsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Unit>> {
    const res = await apiClient.get<PaginatedResponse<Unit>>("/units/", { params });
    return res.data;
  },
  async create(payload: { name: string; code: string }): Promise<Unit> {
    const res = await apiClient.post<SuccessEnvelope<Unit>>("/units/", payload);
    return res.data.data;
  },
};
