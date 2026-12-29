import { apiClient } from "@/api/client";
import type { PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { POSCart, POSCartItem, POSProductLookup, POSRegister, POSSession } from "@/types/pos";

export const posApi = {
  async listRegisters(): Promise<POSRegister[]> {
    const res = await apiClient.get<PaginatedResponse<POSRegister>>("/pos/registers/", {
      params: { page_size: 100, is_active: true },
    });
    return res.data.results;
  },

  async createRegister(body: { name: string; code: string; branch_id: string; warehouse_id: string }): Promise<POSRegister> {
    const res = await apiClient.post<SuccessEnvelope<POSRegister>>("/pos/registers/", body);
    return res.data.data;
  },

  async listOpenSessions(): Promise<POSSession[]> {
    const res = await apiClient.get<PaginatedResponse<POSSession>>("/pos/sessions/", {
      params: { status: "open", page_size: 50 },
    });
    return res.data.results;
  },

  async openSession(payload: { register_id: string; opening_cash: string }): Promise<POSSession> {
    const res = await apiClient.post<SuccessEnvelope<POSSession>>("/pos/sessions/open/", payload);
    return res.data.data;
  },

  async closeSession(id: string, payload: { closing_cash: string; notes?: string }): Promise<POSSession> {
    const res = await apiClient.post<SuccessEnvelope<POSSession>>(`/pos/sessions/${id}/close/`, payload);
    return res.data.data;
  },

  async searchProducts(q: string, warehouseId?: string): Promise<POSProductLookup[]> {
    // Deliberately wrapped in {"products": [...]} rather than a bare list
    // (apps.pos.views.product_lookup.POSProductSearchView's own comment:
    // a bare list would be mistaken for an already-paginated response by
    // SuccessEnvelopeMixin and skip the envelope entirely) -- verified
    // live: {success, message, data: {products: [...]}}.
    const res = await apiClient.get<SuccessEnvelope<{ products: POSProductLookup[] }>>("/pos/products/search/", {
      params: { q, warehouse_id: warehouseId },
    });
    return res.data.data.products;
  },

  async getCart(cartId: string): Promise<POSCart> {
    const res = await apiClient.get<SuccessEnvelope<POSCart>>(`/pos/carts/${cartId}/`);
    return res.data.data;
  },

  async createCart(payload: { session_id: string; customer_id?: string }): Promise<POSCart> {
    const res = await apiClient.post<SuccessEnvelope<POSCart>>("/pos/carts/", payload);
    return res.data.data;
  },

  // NOTE: the item endpoints below return only the ONE item they acted
  // on (apps.pos.views.cart.POSCartViewSet.items/item_detail), never the
  // whole cart -- callers that need fresh totals/lines re-fetch via
  // getCart() afterward rather than assuming these responses carry them.
  async addItem(
    cartId: string,
    payload: { product_id?: string; variant_id?: string; quantity: string },
  ): Promise<POSCartItem> {
    const res = await apiClient.post<SuccessEnvelope<POSCartItem>>(`/pos/carts/${cartId}/items/`, payload);
    return res.data.data;
  },

  async updateItem(cartId: string, itemId: number, payload: { quantity?: string }): Promise<POSCartItem> {
    const res = await apiClient.patch<SuccessEnvelope<POSCartItem>>(`/pos/carts/${cartId}/items/${itemId}/`, payload);
    return res.data.data;
  },

  async removeItem(cartId: string, itemId: number): Promise<void> {
    await apiClient.delete(`/pos/carts/${cartId}/items/${itemId}/`);
  },

  // Answers with the cart and, beside it, its order, fulfilment and payment.
  async checkout(cartId: string, tenderType: string): Promise<POSCart> {
    const res = await apiClient.post<SuccessEnvelope<{ cart: POSCart }>>(`/pos/carts/${cartId}/checkout/`, {
      tender_type: tenderType,
    });
    return res.data.data.cart;
  },
};
