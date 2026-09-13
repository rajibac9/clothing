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
