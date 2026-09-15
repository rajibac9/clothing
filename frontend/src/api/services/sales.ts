import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type {
  SalesFulfillment,
  SalesFulfillmentCreateInput,
  SalesOrder,
  SalesOrderCreateInput,
  SalesOrderLine,
  SalesOrderLineInput,
  SalesOrderUpdateInput,
} from "@/types/sales";

export const salesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<SalesOrder>> {
    const res = await apiClient.get<PaginatedResponse<SalesOrder>>("/sales-orders/", { params });
    return res.data;
  },
  async get(id: string): Promise<SalesOrder> {
    const res = await apiClient.get<SuccessEnvelope<SalesOrder>>(`/sales-orders/${id}/`);
    return res.data.data;
  },
  async create(input: SalesOrderCreateInput): Promise<SalesOrder> {
    const res = await apiClient.post<SuccessEnvelope<SalesOrder>>("/sales-orders/", input);
    return res.data.data;
  },
  async update(id: string, input: SalesOrderUpdateInput): Promise<SalesOrder> {
    const res = await apiClient.patch<SuccessEnvelope<SalesOrder>>(`/sales-orders/${id}/`, input);
    return res.data.data;
  },
  async confirm(id: string): Promise<SalesOrder> {
    const res = await apiClient.post<SuccessEnvelope<SalesOrder>>(`/sales-orders/${id}/confirm/`);
    return res.data.data;
  },
  async cancel(id: string): Promise<SalesOrder> {
    const res = await apiClient.post<SuccessEnvelope<SalesOrder>>(`/sales-orders/${id}/cancel/`);
    return res.data.data;
  },
  async close(id: string): Promise<SalesOrder> {
    const res = await apiClient.post<SuccessEnvelope<SalesOrder>>(`/sales-orders/${id}/close/`);
    return res.data.data;
  },
  async addLine(id: string, input: SalesOrderLineInput): Promise<SalesOrderLine> {
    const res = await apiClient.post<SuccessEnvelope<SalesOrderLine>>(`/sales-orders/${id}/lines/`, input);
    return res.data.data;
  },
  async updateLine(id: string, lineId: number, input: Partial<SalesOrderLineInput>): Promise<SalesOrderLine> {
    const res = await apiClient.patch<SuccessEnvelope<SalesOrderLine>>(`/sales-orders/${id}/lines/${lineId}/`, input);
    return res.data.data;
  },
  async removeLine(id: string, lineId: number): Promise<void> {
    await apiClient.delete(`/sales-orders/${id}/lines/${lineId}/`);
  },
};

export const fulfillmentsApi = {
  async list(params?: ListParams & { sales_order?: string }): Promise<PaginatedResponse<SalesFulfillment>> {
    const res = await apiClient.get<PaginatedResponse<SalesFulfillment>>("/sales-fulfillments/", { params });
    return res.data;
  },
  async get(id: string): Promise<SalesFulfillment> {
    const res = await apiClient.get<SuccessEnvelope<SalesFulfillment>>(`/sales-fulfillments/${id}/`);
    return res.data.data;
  },
  async create(input: SalesFulfillmentCreateInput): Promise<SalesFulfillment> {
    const res = await apiClient.post<SuccessEnvelope<SalesFulfillment>>("/sales-fulfillments/", input);
    return res.data.data;
  },
  async post(id: string): Promise<SalesFulfillment> {
    const res = await apiClient.post<SuccessEnvelope<SalesFulfillment>>(`/sales-fulfillments/${id}/post/`);
    return res.data.data;
  },
  async cancel(id: string): Promise<SalesFulfillment> {
    const res = await apiClient.post<SuccessEnvelope<SalesFulfillment>>(`/sales-fulfillments/${id}/cancel/`);
    return res.data.data;
  },
};
