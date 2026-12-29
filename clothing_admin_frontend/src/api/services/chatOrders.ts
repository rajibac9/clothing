import { apiClient } from "@/api/client";
import type { SuccessEnvelope } from "@/types/api";
import type { ChatOrderForm, ChatOrderMade, NewChatOrder, PhoneLookup } from "@/types/chatOrders";

export const chatOrdersApi = {
  form: async () => (await apiClient.get<SuccessEnvelope<ChatOrderForm>>("/chat-orders/form/")).data.data,
  /** Who this number is, their last address, and what they ordered this week. */
  lookup: async (phone: string) => (await apiClient.get<SuccessEnvelope<PhoneLookup>>("/chat-orders/lookup/", { params: { phone } })).data.data,
  /** Sending the same `request_key` again gives the first order back. */
  create: async (order: NewChatOrder) => (await apiClient.post<SuccessEnvelope<ChatOrderMade>>("/chat-orders/", order)).data.data,
};
