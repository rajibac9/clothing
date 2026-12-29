import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { InventoryBalance, StockCommandInput, StockMovement, StockTransfer } from "@/types/inventory";
import type { CountItem, StockCount } from "@/types/inventory-count";

export const inventoryApi = {
  async listBalances(params?: ListParams): Promise<PaginatedResponse<InventoryBalance>> {
    const res = await apiClient.get<PaginatedResponse<InventoryBalance>>("/inventory/", { params });
    return res.data;
  },
  async listMovements(params?: ListParams): Promise<PaginatedResponse<StockMovement>> {
    const res = await apiClient.get<PaginatedResponse<StockMovement>>("/inventory/movements/", { params });
    return res.data;
  },
  async listTransfers(params?: ListParams): Promise<PaginatedResponse<StockTransfer>> {
    const res = await apiClient.get<PaginatedResponse<StockTransfer>>("/inventory/transfers/", { params });
    return res.data;
  },
  async getTransfer(id: string): Promise<StockTransfer> {
    const res = await apiClient.get<SuccessEnvelope<StockTransfer>>(`/inventory/transfers/${id}/`);
    return res.data.data;
  },
  async createTransfer(payload: {
    source_warehouse_id: string;
    destination_warehouse_id: string;
    reference?: string;
    notes?: string;
    lines: { product_id?: string; variant_id?: string; quantity: string }[];
  }): Promise<StockTransfer> {
    const res = await apiClient.post<SuccessEnvelope<StockTransfer>>("/inventory/transfers/", payload);
    return res.data.data;
  },
  async approveTransfer(id: string): Promise<StockTransfer> {
    const res = await apiClient.post<SuccessEnvelope<StockTransfer>>(`/inventory/transfers/${id}/approve/`);
    return res.data.data;
  },
  async completeTransfer(id: string): Promise<StockTransfer> {
    const res = await apiClient.post<SuccessEnvelope<StockTransfer>>(`/inventory/transfers/${id}/complete/`);
    return res.data.data;
  },
  async cancelTransfer(id: string): Promise<StockTransfer> {
    const res = await apiClient.post<SuccessEnvelope<StockTransfer>>(`/inventory/transfers/${id}/cancel/`);
    return res.data.data;
  },
  async adjustStock(payload: StockCommandInput & { direction: "in" | "out" }): Promise<void> {
    await apiClient.post("/inventory/adjust/", payload);
  },
  async receiveStock(payload: StockCommandInput): Promise<void> {
    await apiClient.post("/inventory/receive/", payload);
  },
  async openingStock(payload: StockCommandInput): Promise<void> {
    await apiClient.post("/inventory/opening-stock/", payload);
  },
  async updateBalanceSettings(
    balanceId: string,
    payload: { reorder_level?: string; reorder_quantity?: string; allow_negative_stock?: boolean },
  ): Promise<InventoryBalance> {
    const res = await apiClient.patch<SuccessEnvelope<InventoryBalance>>(
      `/inventory/${balanceId}/settings/`,
      payload,
    );
    return res.data.data;
  },
  async listCounts(params?: ListParams): Promise<PaginatedResponse<StockCount>> {
    const res = await apiClient.get<PaginatedResponse<StockCount>>("/inventory/counts/", { params });
    return res.data;
  },
  async getCount(id: string): Promise<StockCount> {
    const res = await apiClient.get<SuccessEnvelope<StockCount>>(`/inventory/counts/${id}/`);
    return res.data.data;
  },
  async createCount(input: { warehouse_id: string; notes: string; items: CountItem[] }): Promise<StockCount> {
    const res = await apiClient.post<SuccessEnvelope<StockCount>>("/inventory/counts/", input);
    return res.data.data;
  },
  async writeCounted(id: string, lines: (CountItem & { counted_quantity: string })[]): Promise<StockCount> {
    const res = await apiClient.post<SuccessEnvelope<StockCount>>(`/inventory/counts/${id}/count-lines/`, { lines });
    return res.data.data;
  },
  async finishCount(id: string): Promise<StockCount> {
    const res = await apiClient.post<SuccessEnvelope<StockCount>>(`/inventory/counts/${id}/finalize/`);
    return res.data.data;
  },
  async cancelCount(id: string): Promise<StockCount> {
    const res = await apiClient.post<SuccessEnvelope<StockCount>>(`/inventory/counts/${id}/cancel/`);
    return res.data.data;
  },
};
