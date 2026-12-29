import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { NewOwner, PlatformEvent, PlatformOverview, ShopDetail, ShopRow } from "@/types/platform";
import type { CourierCode, ShopCourier } from "@/types/shipping";

const SHOPS = "/platform/shops/";
/** An email goes out before the server answers. */
const MAIL = { timeout: 60_000 };

/** For platform admins: the shops from outside. No request here names an open shop. */
export const platformApi = {
  overview: async () => (await apiClient.get<SuccessEnvelope<PlatformOverview>>("/platform/overview/")).data.data,
  shops: async (params?: ListParams) => (await apiClient.get<PaginatedResponse<ShopRow>>(SHOPS, { params })).data,
  shop: async (id: string) => (await apiClient.get<SuccessEnvelope<ShopDetail>>(`${SHOPS}${id}/`)).data.data,
  addShop: async (body: { name: string; city: string; owner: NewOwner }) => (await apiClient.post<SuccessEnvelope<ShopDetail>>(SHOPS, body, MAIL)).data.data,
  /** One more owner. For one who has no password yet it sends a new link. */
  addOwner: async (id: string, owner: NewOwner) => (await apiClient.post<SuccessEnvelope<ShopDetail>>(`${SHOPS}${id}/owners/`, owner, MAIL)).data.data,
  setStatus: async (id: string, body: { status: "active" | "suspended"; note?: string }) => (await apiClient.post<SuccessEnvelope<ShopDetail>>(`${SHOPS}${id}/status/`, body)).data.data,
  events: async (id: string, params?: ListParams) => (await apiClient.get<PaginatedResponse<PlatformEvent>>(`${SHOPS}${id}/events/`, { params })).data,
  changeCourier: async (id: string, code: CourierCode, body: { is_active?: boolean; pickup_address?: string }) =>
    (await apiClient.patch<SuccessEnvelope<ShopCourier>>(`${SHOPS}${id}/couriers/${code}/`, body, { timeout: 60_000 })).data.data,
};
