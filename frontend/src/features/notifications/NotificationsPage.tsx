import { useMutation, useQueryClient } from "@tanstack/react-query";

import { notificationsApi } from "@/api/services/notifications";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { useToast } from "@/components/ui/ToastProvider";
import type { Notification } from "@/types/notifications";
import { formatRelative } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const { push } = useToast();

  const markRead = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const markAll = useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      push({ variant: "success", title: "All notifications marked as read" });
    },
  });

  return (
    <ResourceListPage<Notification>
      title="Notifications"
      description="Low stock alerts, new orders, approvals, and system notices."
      queryKey="notifications-list"
      listFn={notificationsApi.list}
      rowKey={(n) => n.id}
      emptyTitle="No notifications yet"
      headerAction={
        <Button variant="outline" onClick={() => markAll.mutate()} loading={markAll.isPending}>
          Mark all as read
        </Button>
      }
      onRowClick={(n) => !n.is_read && markRead.mutate(n.id)}
      columns={[
        {
          key: "title",
          header: "Notification",
          render: (n) => (
            <div>
              <p className={n.is_read ? "text-slate-500" : "font-medium text-slate-900"}>{n.title}</p>
              <p className="text-xs text-slate-400">{n.message}</p>
            </div>
          ),
        },
        { key: "severity", header: "Severity", render: (n) => <Badge status={statusVariant(n.severity)}>{n.severity}</Badge> },
        { key: "is_read", header: "Status", render: (n) => (n.is_read ? <Badge status="neutral">Read</Badge> : <Badge status="info">Unread</Badge>) },
        { key: "created_at", header: "When", render: (n) => formatRelative(n.created_at) },
      ]}
    />
  );
}
