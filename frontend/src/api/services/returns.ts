import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { ReturnReason, SalesReturn, SalesReturnCreateInput, SalesReturnLine, SalesReturnLineInput } from "@/types/returns";

export const returnsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<SalesReturn>> {
    const res = await apiClient.get<PaginatedResponse<SalesReturn>>("/returns/", { params });
    return res.data;
  },
  async get(id: string): Promise<SalesReturn> {
    const res = await apiClient.get<SuccessEnvelope<SalesReturn>>(`/returns/${id}/`);
    return res.data.data;
  },
  async create(input: SalesReturnCreateInput): Promise<SalesReturn> {
    const res = await apiClient.post<SuccessEnvelope<SalesReturn>>("/returns/", input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/returns/${id}/`);
  },
  async addLine(id: string, input: SalesReturnLineInput): Promise<SalesReturnLine> {
    const res = await apiClient.post<SuccessEnvelope<SalesReturnLine>>(`/returns/${id}/lines/`, input);
    return res.data.data;
  },
  async removeLine(id: string, lineId: number): Promise<void> {
    await apiClient.delete(`/returns/${id}/lines/${lineId}/`);
  },
  async submit(id: string): Promise<SalesReturn> {
    const res = await apiClient.post<SuccessEnvelope<SalesReturn>>(`/returns/${id}/submit/`);
    return res.data.data;
  },
  async approve(id: string): Promise<SalesReturn> {
    const res = await apiClient.post<SuccessEnvelope<SalesReturn>>(`/returns/${id}/approve/`);
    return res.data.data;
  },
  async reject(id: string, rejection_reason: string): Promise<SalesReturn> {
    const res = await apiClient.post<SuccessEnvelope<SalesReturn>>(`/returns/${id}/reject/`, { rejection_reason });
    return res.data.data;
  },
  async receive(id: string): Promise<SalesReturn> {
    const res = await apiClient.post<SuccessEnvelope<SalesReturn>>(`/returns/${id}/receive/`);
    return res.data.data;
  },
  async complete(id: string): Promise<SalesReturn> {
    const res = await apiClient.post<SuccessEnvelope<SalesReturn>>(`/returns/${id}/complete/`);
    return res.data.data;
  },
  async cancel(id: string): Promise<SalesReturn> {
    const res = await apiClient.post<SuccessEnvelope<SalesReturn>>(`/returns/${id}/cancel/`);
    return res.data.data;
  },
};

export const returnReasonsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<ReturnReason>> {
    const res = await apiClient.get<PaginatedResponse<ReturnReason>>("/returns/reasons/", { params });
    return res.data;
  },
  async create(input: { name: string; description?: string }): Promise<ReturnReason> {
    const res = await apiClient.post<SuccessEnvelope<ReturnReason>>("/returns/reasons/", input);
    return res.data.data;
  },
  async update(id: string, input: Partial<{ name: string; description: string; is_active: boolean }>): Promise<ReturnReason> {
    const res = await apiClient.patch<SuccessEnvelope<ReturnReason>>(`/returns/reasons/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/returns/reasons/${id}/`);
  },
};
