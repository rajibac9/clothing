import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { Notification } from "@/types/notifications";

export const notificationsApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<Notification>> {
    const res = await apiClient.get<PaginatedResponse<Notification>>("/notifications/", { params });
    return res.data;
  },
  async unreadCount(): Promise<number> {
    // A plain dict response (`Response({"count": count})`) still gets
    // wrapped by SuccessEnvelopeMixin into {success, message, data:
    // {count}} -- verified live; only a LIST response bypasses the
    // envelope (see common/mixins.py's own `is_plain_object` check).
    const res = await apiClient.get<SuccessEnvelope<{ count: number }>>("/notifications/unread-count/");
    return res.data.data.count;
  },
  async markRead(id: string): Promise<void> {
    await apiClient.post(`/notifications/${id}/read/`);
  },
  async markAllRead(): Promise<void> {
    await apiClient.post("/notifications/read-all/");
  },
  async dismiss(id: string): Promise<void> {
    await apiClient.post(`/notifications/${id}/dismiss/`);
  },
};
