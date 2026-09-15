import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { CouponCode, CouponCodeInput, Promotion, PromotionCreateInput, PromotionUsage } from "@/types/promotions";

export const promotionsApi = {
  async list(params?: ListParams & { status?: string }): Promise<PaginatedResponse<Promotion>> {
    const res = await apiClient.get<PaginatedResponse<Promotion>>("/promotions/", { params });
    return res.data;
  },
  async get(id: string): Promise<Promotion> {
    const res = await apiClient.get<SuccessEnvelope<Promotion>>(`/promotions/${id}/`);
    return res.data.data;
  },
  async create(input: PromotionCreateInput): Promise<Promotion> {
    const res = await apiClient.post<SuccessEnvelope<Promotion>>("/promotions/", input);
    return res.data.data;
  },
  async update(id: string, input: Partial<PromotionCreateInput>): Promise<Promotion> {
    const res = await apiClient.patch<SuccessEnvelope<Promotion>>(`/promotions/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/promotions/${id}/`);
  },
  async activate(id: string): Promise<Promotion> {
    const res = await apiClient.post<SuccessEnvelope<Promotion>>(`/promotions/${id}/activate/`);
    return res.data.data;
  },
  async pause(id: string): Promise<Promotion> {
    const res = await apiClient.post<SuccessEnvelope<Promotion>>(`/promotions/${id}/pause/`);
    return res.data.data;
  },
  async archive(id: string): Promise<Promotion> {
    const res = await apiClient.post<SuccessEnvelope<Promotion>>(`/promotions/${id}/archive/`);
    return res.data.data;
  },
  async usage(id: string, params?: ListParams): Promise<PaginatedResponse<PromotionUsage>> {
    const res = await apiClient.get<PaginatedResponse<PromotionUsage>>(`/promotions/${id}/usage/`, { params });
    return res.data;
  },
};

export const couponsApi = {
  async list(params?: ListParams & { promotion?: string }): Promise<PaginatedResponse<CouponCode>> {
    const res = await apiClient.get<PaginatedResponse<CouponCode>>("/coupons/", { params });
    return res.data;
  },
  async create(input: CouponCodeInput): Promise<CouponCode> {
    const res = await apiClient.post<SuccessEnvelope<CouponCode>>("/coupons/", input);
    return res.data.data;
  },
  async update(id: string, input: Partial<CouponCodeInput>): Promise<CouponCode> {
    const res = await apiClient.patch<SuccessEnvelope<CouponCode>>(`/coupons/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/coupons/${id}/`);
  },
  async activate(id: string): Promise<CouponCode> {
    const res = await apiClient.post<SuccessEnvelope<CouponCode>>(`/coupons/${id}/activate/`);
    return res.data.data;
  },
  async deactivate(id: string): Promise<CouponCode> {
    const res = await apiClient.post<SuccessEnvelope<CouponCode>>(`/coupons/${id}/deactivate/`);
    return res.data.data;
  },
};
