import { apiClient } from "@/api/client";
import type { ListParams, PaginatedResponse, SuccessEnvelope } from "@/types/api";
import type { AlertRule, AlertRuleInput, Notification, NotificationPreferences, NotificationSettings, NotificationTypePreference } from "@/types/notifications";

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

export const notificationPreferencesApi = {
  async get(): Promise<NotificationPreferences> {
    const res = await apiClient.get<SuccessEnvelope<NotificationPreferences>>("/notifications/preferences/");
    return res.data.data;
  },
  async updateSettings(input: Partial<NotificationSettings>): Promise<NotificationSettings> {
    const res = await apiClient.patch<SuccessEnvelope<NotificationSettings>>("/notifications/preferences/", input);
    return res.data.data;
  },
  async updateTypePreference(notificationType: string, input: Partial<NotificationTypePreference>): Promise<NotificationTypePreference> {
    const res = await apiClient.put<SuccessEnvelope<NotificationTypePreference>>(`/notifications/preferences/${notificationType}/`, input);
    return res.data.data;
  },
};

export const alertRulesApi = {
  async list(params?: ListParams): Promise<PaginatedResponse<AlertRule>> {
    const res = await apiClient.get<PaginatedResponse<AlertRule>>("/notifications/rules/", { params });
    return res.data;
  },
  async create(input: AlertRuleInput & { name: string; event_type: string; recipient_permission_code: string; channels: string[] }): Promise<AlertRule> {
    const res = await apiClient.post<SuccessEnvelope<AlertRule>>("/notifications/rules/", input);
    return res.data.data;
  },
  async update(id: string, input: AlertRuleInput): Promise<AlertRule> {
    const res = await apiClient.patch<SuccessEnvelope<AlertRule>>(`/notifications/rules/${id}/`, input);
    return res.data.data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/notifications/rules/${id}/`);
  },
};
