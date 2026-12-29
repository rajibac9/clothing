import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { CashParcel, NewStatement, Payout, ShopCash, ShopDue, Statement, StatementLine } from "@/types/cash";
import type { CourierCode } from "@/types/shipping";

const page = <T>(path: string) => async (params?: ListParams) => (await apiClient.get<PaginatedResponse<T>>(path, { params })).data;

/** Platform admins only: the couriers pay into the platform's account. */
export const statementsApi = {
  list: page<Statement>("/courier-statements/"),
  get: async (id: string) => (await apiClient.get<SuccessEnvelope<Statement>>(`/courier-statements/${id}/`)).data.data,
  /** What a statement of theirs could name, in every shop. */
  async parcels(courier: CourierCode, onTheWay: boolean): Promise<{ parcels: CashParcel[]; more: boolean }> {
    const params = { courier, on_the_way: onTheWay };
    return (await apiClient.get<SuccessEnvelope<{ parcels: CashParcel[]; more: boolean }>>("/courier-statements/parcels/", { params })).data.data;
  },
  /** All of it is recorded, or nothing. */
  enter: async (body: NewStatement) => (await apiClient.post<SuccessEnvelope<Statement>>("/courier-statements/", body, { timeout: 120_000 })).data.data,
};

export const payoutsApi = {
  list: page<Payout>("/courier-payouts/"),
  due: async () => (await apiClient.get<SuccessEnvelope<{ shops: ShopDue[] }>>("/courier-payouts/due/")).data.data.shops,
  /** Records a transfer already made. Refused when the shop is owed something else by now. */
  pay: async (body: { shop: string; amount: string; paid_on: string; reference: string }) =>
    (await apiClient.post<SuccessEnvelope<Payout>>("/courier-payouts/", body)).data.data,
};

/** The shop's own view. */
export const shopCashApi = {
  summary: async () => (await apiClient.get<SuccessEnvelope<ShopCash>>("/courier-cash/")).data.data,
  parcels: page<CashParcel>("/courier-cash/parcels/"),
  lines: page<StatementLine>("/courier-cash/lines/"),
};
