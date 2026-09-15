export interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  severity: string;
  priority: string;
  status: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
  expires_at: string | null;
  entity: { type: string; id: string } | null;
  action: { type: string } | null;
  metadata: Record<string, unknown>;
}

export interface NotificationSettings {
  language: string;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  daily_digest_enabled: boolean;
  weekly_digest_enabled: boolean;
}

export interface NotificationTypePreference {
  notification_type: string;
  in_app_enabled: boolean;
  email_enabled: boolean;
  push_enabled: boolean;
}

export interface NotificationPreferences {
  settings: NotificationSettings;
  type_preferences: NotificationTypePreference[];
}

export interface AlertRule {
  id: string;
  name: string;
  event_type: string;
  is_active: boolean;
  severity: string;
  priority: string;
  threshold_value: string | null;
  comparison: string;
  recipient_permission_code: string;
  channels: string[];
  cooldown_minutes: number;
}

export interface AlertRuleInput {
  name?: string;
  event_type?: string;
  is_active?: boolean;
  severity?: string;
  priority?: string;
  threshold_value?: string | null;
  comparison?: string;
  recipient_permission_code?: string;
  channels?: string[];
  cooldown_minutes?: number;
}
