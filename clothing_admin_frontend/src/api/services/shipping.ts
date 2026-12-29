import { apiClient } from "@/api/client";
import type { PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { CourierBranch, CourierCode, NewShipment, Shipment, ShipmentOptions, ShopCourier } from "@/types/shipping";

const act = async (id: string, action: string, body?: object): Promise<Shipment> =>
  (await apiClient.post<SuccessEnvelope<Shipment>>(`/shipments/${id}/${action}/`, body)).data.data;

export const shipmentsApi = {
  /** Newest first. */
  async ofOrder(salesOrderId: string): Promise<Shipment[]> {
    const res = await apiClient.get<PaginatedResponse<Shipment>>("/shipments/", { params: { sales_order: salesOrderId } });
    return res.data.results;
  },
  async options(salesOrderId: string): Promise<ShipmentOptions> {
    const res = await apiClient.get<SuccessEnvelope<ShipmentOptions>>("/shipments/options/", { params: { sales_order: salesOrderId } });
    return res.data.data;
  },
  /** Books a real parcel. The courier's refusal comes back as state "failed", not as an error.
   * It waits longer than the server waits for the courier. */
  async send(body: NewShipment): Promise<Shipment> {
    return (await apiClient.post<SuccessEnvelope<Shipment>>("/shipments/", body, { timeout: 60_000 })).data.data;
  },
  /** Asks where it is. One we are unsure of is looked for by our reference. */
  check: (id: string) => act(id, "check"),
  handOver: (id: string) => act(id, "hand-over"),
  /** After a lost answer: the number found at the courier, or "" when it isn't there. */
  settle: (id: string, courier_order_id: string) => act(id, "settle", { courier_order_id }),
  /** Cancels it with the courier when the parcel says `cancels`, else records that staff did. */
  cancelled: (id: string) => act(id, "cancelled"),
};

export const couriersApi = {
  async list(): Promise<{ live: boolean; couriers: ShopCourier[] }> {
    return (await apiClient.get<SuccessEnvelope<{ live: boolean; couriers: ShopCourier[] }>>("/couriers/")).data.data;
  },
  async branches(code: CourierCode): Promise<CourierBranch[]> {
    return (await apiClient.get<SuccessEnvelope<{ branches: CourierBranch[] }>>(`/couriers/${code}/branches/`, { timeout: 60_000 })).data.data.branches;
  },
  /** Where they can collect. Platform admins only: it lists every shop's. */
  async addresses(code: CourierCode): Promise<string[]> {
    return (await apiClient.get<SuccessEnvelope<{ addresses: string[] }>>(`/platform/couriers/${code}/addresses/`, { timeout: 60_000 })).data.data.addresses;
  },
  async update(code: CourierCode, changes: Partial<Pick<ShopCourier, "is_active" | "pickup_address" | "source_branch">>): Promise<ShopCourier> {
    return (await apiClient.patch<SuccessEnvelope<ShopCourier>>(`/couriers/${code}/`, changes)).data.data;
  },
  /** Returns what to tell staff. A rider really comes. */
  async askPickup(code: CourierCode): Promise<string> {
    return (await apiClient.post<{ message: string }>(`/couriers/${code}/pickup/`, undefined, { timeout: 60_000 })).data.message;
  },
};
