import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Settings } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { notificationsApi } from "@/api/services/notifications";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import type { Notification } from "@/types/notifications";
import { formatRelative } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";
import { entityRoute } from "./entityRoutes";

export function NotificationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();

  const markRead = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications", "unread-count"] });
    },
  });

  const markAll = useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications", "unread-count"] });
      push({ variant: "success", title: "All notifications marked as read" });
    },
  });

  const handleOpen = (n: Notification) => {
    if (!n.is_read) markRead.mutate(n.id);
    const route = entityRoute(n.entity);
    if (route) navigate(route);
  };

  return (
    <ResourceListPage<Notification>
      title="Notifications"
      description="Low stock alerts, new orders, approvals, and system notices."
      queryKey="notifications-list"
      listFn={notificationsApi.list}
      rowKey={(n) => n.id}
      emptyTitle="No notifications yet"
      headerAction={
        <div className="flex items-center gap-2">
          <Can code={PERMISSIONS.notificationRule.view}>
            <Button variant="outline" onClick={() => navigate("/app/notifications/rules")}>Alert Rules</Button>
          </Can>
          <Button variant="outline" onClick={() => navigate("/app/notifications/preferences")}>
            <Settings className="h-4 w-4" /> Preferences
          </Button>
          <Button variant="outline" onClick={() => markAll.mutate()} loading={markAll.isPending}>
            Mark all as read
          </Button>
        </div>
      }
      onRowClick={handleOpen}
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
