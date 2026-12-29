import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { notificationsApi } from "@/api/services/notifications";
import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";
import { EmptyState } from "@/components/ui/EmptyState";
import { entityRoute } from "@/features/notifications/entityRoutes";
import type { Notification } from "@/types/notifications";
import { cn } from "@/utils/cn";
import { formatRelative } from "@/utils/format";

export function NotificationBell() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: count = 0 } = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: notificationsApi.unreadCount,
    refetchInterval: 60_000,
  });
  const { data: recent } = useQuery({
    // A new one changes the count, and so this list.
    queryKey: ["notifications", "recent", count],
    queryFn: () => notificationsApi.list({ page_size: 6, ordering: "-created_at" }),
    placeholderData: (before) => before,
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    void queryClient.invalidateQueries({ queryKey: ["notifications-list"] });
  };
  const markRead = useMutation({ mutationFn: notificationsApi.markRead, onSuccess: refresh });
  const markAll = useMutation({ mutationFn: notificationsApi.markAllRead, onSuccess: refresh });

  const openOne = (n: Notification) => {
    if (!n.is_read) markRead.mutate(n.id);
    navigate(entityRoute(n.entity) ?? "/app/notifications");
  };

  return (
    <Dropdown
      className="-right-10 w-88 py-0 sm:right-0"
      trigger={({ open, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-label={count ? `Notifications, ${count} not read` : "Notifications"}
          className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <Bell className="h-4.5 w-4.5" />
          {count > 0 && (
            <span aria-hidden className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-fill px-1 text-[10px] font-semibold text-on-primary ring-2 ring-surface">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="flex h-11 items-center justify-between border-b border-slate-100 px-3">
            <span className="text-sm font-semibold text-slate-900">Notifications</span>
            {count > 0 && (
              <button type="button" onClick={() => markAll.mutate()} className="rounded px-1 text-xs font-medium text-brand-600 hover:underline">
                Mark all as read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto py-1">
            {!recent?.results.length ? (
              <EmptyState icon={Bell} title="Nothing new" />
            ) : (
              recent.results.map((n) => (
                <DropdownItem
                  key={n.id}
                  onClick={() => {
                    close();
                    openOne(n);
                  }}
                >
                  <span className="flex min-w-0 gap-2.5">
                    <span className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", n.is_read ? "bg-transparent" : "bg-brand-600")} />
                    <span className="min-w-0">
                      <span className={cn("block", n.is_read ? "text-slate-600" : "font-medium text-slate-900")}>
                        {n.title}
                        {!n.is_read && <span className="sr-only">, not read</span>}
                      </span>
                      <span className="block truncate text-xs text-slate-500">{n.message}</span>
                      <span className="block text-xs text-slate-400">{formatRelative(n.created_at)}</span>
                    </span>
                  </span>
                </DropdownItem>
              ))
            )}
          </div>
          <Link
            to="/app/notifications"
            onClick={close}
            className="block rounded-b-xl border-t border-slate-100 px-3 py-2.5 text-center text-sm font-medium text-brand-600 hover:bg-slate-50 focus-visible:-outline-offset-2"
          >
            See all
          </Link>
        </>
      )}
    </Dropdown>
  );
}
