import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { OnlineOrder, ShopRow, WebsiteChoices, WebsiteSettings } from "@/types/website";

export const websiteApi = {
  async get(): Promise<WebsiteSettings> {
    const res = await apiClient.get<SuccessEnvelope<WebsiteSettings>>("/settings/website/");
    return res.data.data;
  },
  /** Only the sections sent change. */
  async update(changes: Partial<WebsiteChoices>): Promise<WebsiteSettings> {
    const res = await apiClient.patch<SuccessEnvelope<WebsiteSettings>>("/settings/website/", changes);
    return res.data.data;
  },
};

export const onlineOrdersApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<OnlineOrder>> {
    const res = await apiClient.get<PaginatedResponse<OnlineOrder>>("/online-orders/", { params });
    return res.data;
  },
  async get(id: string): Promise<OnlineOrder> {
    const res = await apiClient.get<SuccessEnvelope<OnlineOrder>>(`/online-orders/${id}/`);
    return res.data.data;
  },
  /** Staff spoke to the shopper: the stock is theirs. */
  async accept(id: string): Promise<OnlineOrder> {
    const res = await apiClient.post<SuccessEnvelope<OnlineOrder>>(`/online-orders/${id}/accept/`);
    return res.data.data;
  },
  /** Cancels the sales order and puts the stock back on sale. */
  async decline(id: string): Promise<OnlineOrder> {
    const res = await apiClient.post<SuccessEnvelope<OnlineOrder>>(`/online-orders/${id}/decline/`);
    return res.data.data;
  },
};

/** Platform administrators only; the backend refuses everyone else. */
export const shopsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<ShopRow>> {
    const res = await apiClient.get<PaginatedResponse<ShopRow>>("/shops/", { params });
    return res.data;
  },
};
