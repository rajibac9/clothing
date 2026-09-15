import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type {
  GoodsReceipt,
  GoodsReceiptCreateInput,
  PurchaseOrder,
  PurchaseOrderCreateInput,
  PurchaseOrderLine,
  PurchaseOrderLineInput,
  PurchaseOrderUpdateInput,
} from "@/types/purchasing";

export const purchasingApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<PurchaseOrder>> {
    const res = await apiClient.get<PaginatedResponse<PurchaseOrder>>("/purchase-orders/", { params });
    return res.data;
  },
  async get(id: string): Promise<PurchaseOrder> {
    const res = await apiClient.get<SuccessEnvelope<PurchaseOrder>>(`/purchase-orders/${id}/`);
    return res.data.data;
  },
  async create(input: PurchaseOrderCreateInput): Promise<PurchaseOrder> {
    const res = await apiClient.post<SuccessEnvelope<PurchaseOrder>>("/purchase-orders/", input);
    return res.data.data;
  },
  async update(id: string, input: PurchaseOrderUpdateInput): Promise<PurchaseOrder> {
    const res = await apiClient.patch<SuccessEnvelope<PurchaseOrder>>(`/purchase-orders/${id}/`, input);
    return res.data.data;
  },
  async submit(id: string): Promise<PurchaseOrder> {
    const res = await apiClient.post<SuccessEnvelope<PurchaseOrder>>(`/purchase-orders/${id}/submit/`);
    return res.data.data;
  },
  async approve(id: string): Promise<PurchaseOrder> {
    const res = await apiClient.post<SuccessEnvelope<PurchaseOrder>>(`/purchase-orders/${id}/approve/`);
    return res.data.data;
  },
  async send(id: string): Promise<PurchaseOrder> {
    const res = await apiClient.post<SuccessEnvelope<PurchaseOrder>>(`/purchase-orders/${id}/send/`);
    return res.data.data;
  },
  async cancel(id: string): Promise<PurchaseOrder> {
    const res = await apiClient.post<SuccessEnvelope<PurchaseOrder>>(`/purchase-orders/${id}/cancel/`);
    return res.data.data;
  },
  async close(id: string): Promise<PurchaseOrder> {
    const res = await apiClient.post<SuccessEnvelope<PurchaseOrder>>(`/purchase-orders/${id}/close/`);
    return res.data.data;
  },
  async addLine(id: string, input: PurchaseOrderLineInput): Promise<PurchaseOrderLine> {
    const res = await apiClient.post<SuccessEnvelope<PurchaseOrderLine>>(`/purchase-orders/${id}/lines/`, input);
    return res.data.data;
  },
  async updateLine(id: string, lineId: number, input: Partial<PurchaseOrderLineInput>): Promise<PurchaseOrderLine> {
    const res = await apiClient.patch<SuccessEnvelope<PurchaseOrderLine>>(`/purchase-orders/${id}/lines/${lineId}/`, input);
    return res.data.data;
  },
  async removeLine(id: string, lineId: number): Promise<void> {
    await apiClient.delete(`/purchase-orders/${id}/lines/${lineId}/`);
  },
};

export const goodsReceiptsApi = {
  async list(params?: ListParams & { purchase_order?: string }): Promise<PaginatedResponse<GoodsReceipt>> {
    const res = await apiClient.get<PaginatedResponse<GoodsReceipt>>("/goods-receipts/", { params });
    return res.data;
  },
  async get(id: string): Promise<GoodsReceipt> {
    const res = await apiClient.get<SuccessEnvelope<GoodsReceipt>>(`/goods-receipts/${id}/`);
    return res.data.data;
  },
  async create(input: GoodsReceiptCreateInput): Promise<GoodsReceipt> {
    const res = await apiClient.post<SuccessEnvelope<GoodsReceipt>>("/goods-receipts/", input);
    return res.data.data;
  },
  async post(id: string): Promise<GoodsReceipt> {
    const res = await apiClient.post<SuccessEnvelope<GoodsReceipt>>(`/goods-receipts/${id}/post/`);
    return res.data.data;
  },
  async cancel(id: string): Promise<GoodsReceipt> {
    const res = await apiClient.post<SuccessEnvelope<GoodsReceipt>>(`/goods-receipts/${id}/cancel/`);
    return res.data.data;
  },
};
