import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Settings } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { notificationsApi } from "@/api/services/notifications";
import { Button } from "@/components/ui/Button";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import type { Notification } from "@/types/notifications";
import { formatRelative } from "@/utils/format";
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
      description="New orders, stock that runs low, and what waits for you."
      queryKey="notifications-list"
      listFn={notificationsApi.list}
      rowKey={(n) => n.id}
      emptyTitle="No notifications yet"
      headerAction={
        <div className="flex flex-wrap items-center gap-2">
          <Can code={PERMISSIONS.notificationRule.view}>
            <Button variant="outline" onClick={() => navigate("/app/notifications/rules")}>When to tell me</Button>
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
            <div className="flex gap-3">
              {/* New, or read. Said in words for who cannot see the dot. */}
              <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.is_read ? "" : ["critical", "error"].includes(n.severity) ? "bg-danger-500" : "bg-brand-500"}`} />
              <div>
                <p className={n.is_read ? "text-slate-600" : "font-medium text-slate-900"}>
                  {!n.is_read && <span className="sr-only">New: </span>}
                  {n.title}
                </p>
                <p className="text-[13px] text-slate-500">{n.message}</p>
              </div>
            </div>
          ),
        },
        { key: "created_at", header: "When", render: (n) => <span className="whitespace-nowrap text-slate-500">{formatRelative(n.created_at)}</span> },
      ]}
    />
  );
}
