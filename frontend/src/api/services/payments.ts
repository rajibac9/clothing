import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type {
  CreateRefundInput,
  Payment,
  PaymentMethod,
  PaymentMethodInput,
  PaymentProvider,
  PaymentProviderInput,
  PaymentTransaction,
  ProcessPaymentInput,
} from "@/types/payments";

export const paymentsApi = {
  async list(params?: ListParams & { sales_order?: string; status?: string }): Promise<PaginatedResponse<Payment>> {
    const res = await apiClient.get<PaginatedResponse<Payment>>("/payments/", { params });
    return res.data;
  },
  async get(id: string): Promise<Payment> {
    const res = await apiClient.get<SuccessEnvelope<Payment>>(`/payments/${id}/`);
    return res.data.data;
  },
  /** Lazily get-or-creates the one Payment aggregate for a sales order
   * (spec: PaymentViewSet.create, never a second Payment per order). */
  async getOrCreateForOrder(salesOrderId: string): Promise<Payment> {
    const res = await apiClient.post<SuccessEnvelope<Payment>>("/payments/", { sales_order_id: salesOrderId });
    return res.data.data;
  },
  async process(id: string, input: ProcessPaymentInput): Promise<PaymentTransaction> {
    const res = await apiClient.post<SuccessEnvelope<PaymentTransaction>>(`/payments/${id}/process/`, input);
    return res.data.data;
  },
  async cancel(id: string): Promise<Payment> {
    const res = await apiClient.post<SuccessEnvelope<Payment>>(`/payments/${id}/cancel/`);
    return res.data.data;
  },
  async refund(id: string, input: CreateRefundInput): Promise<PaymentTransaction> {
    const res = await apiClient.post<SuccessEnvelope<PaymentTransaction>>(`/payments/${id}/refund/`, input);
    return res.data.data;
  },
  async transactions(id: string, params?: ListParams): Promise<PaginatedResponse<PaymentTransaction>> {
    const res = await apiClient.get<PaginatedResponse<PaymentTransaction>>(`/payments/${id}/transactions/`, { params });
    return res.data;
  },
};

export const paymentMethodsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<PaymentMethod>> {
    const res = await apiClient.get<PaginatedResponse<PaymentMethod>>("/payments/methods/", { params });
    return res.data;
  },
  async create(input: PaymentMethodInput & { name: string; code: string; method_type: string }): Promise<PaymentMethod> {
    const res = await apiClient.post<SuccessEnvelope<PaymentMethod>>("/payments/methods/", input);
    return res.data.data;
  },
  async update(id: string, input: PaymentMethodInput): Promise<PaymentMethod> {
    const res = await apiClient.patch<SuccessEnvelope<PaymentMethod>>(`/payments/methods/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/payments/methods/${id}/`);
  },
  async activate(id: string): Promise<PaymentMethod> {
    const res = await apiClient.post<SuccessEnvelope<PaymentMethod>>(`/payments/methods/${id}/activate/`);
    return res.data.data;
  },
  async deactivate(id: string): Promise<PaymentMethod> {
    const res = await apiClient.post<SuccessEnvelope<PaymentMethod>>(`/payments/methods/${id}/deactivate/`);
    return res.data.data;
  },
};

export const paymentProvidersApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<PaymentProvider>> {
    const res = await apiClient.get<PaginatedResponse<PaymentProvider>>("/payments/providers/", { params });
    return res.data;
  },
  async create(input: PaymentProviderInput & { name: string; code: string; provider_type: string }): Promise<PaymentProvider> {
    const res = await apiClient.post<SuccessEnvelope<PaymentProvider>>("/payments/providers/", input);
    return res.data.data;
  },
  async update(id: string, input: PaymentProviderInput): Promise<PaymentProvider> {
    const res = await apiClient.patch<SuccessEnvelope<PaymentProvider>>(`/payments/providers/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/payments/providers/${id}/`);
  },
};
