import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { Link } from "react-router-dom";

import { notificationsApi } from "@/api/services/notifications";
import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatRelative } from "@/utils/format";

export function NotificationBell() {
  const queryClient = useQueryClient();

  const { data: count } = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: notificationsApi.unreadCount,
    refetchInterval: 60_000,
  });

  const { data: recent } = useQuery({
    queryKey: ["notifications", "recent"],
    queryFn: () => notificationsApi.list({ page_size: 6, ordering: "-created_at" }),
  });

  const markAllRead = async () => {
    await notificationsApi.markAllRead();
    void queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  return (
    <Dropdown
      trigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-label="Notifications"
          className="relative rounded-full p-2 text-slate-500 hover:bg-slate-100"
        >
          <Bell className="h-5 w-5" />
          {!!count && count > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-500 px-1 text-[10px] font-semibold text-white">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </button>
      )}
      className="w-80"
    >
      {(close) => (
        <div>
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-sm font-semibold text-slate-900">Notifications</span>
            <button type="button" onClick={markAllRead} className="text-xs font-medium text-brand-600 hover:underline">
              Mark all as read
            </button>
          </div>
          <div className="max-h-80 overflow-y-auto border-t border-slate-100">
            {!recent || recent.results.length === 0 ? (
              <EmptyState title="No notifications yet" description="You're all caught up." />
            ) : (
              recent.results.map((n) => (
                <DropdownItem key={n.id} onClick={() => close()}>
                  <span className="flex w-full flex-col gap-0.5">
                    <span className={n.is_read ? "text-slate-500" : "font-medium text-slate-900"}>{n.title}</span>
                    <span className="text-xs text-slate-400">{formatRelative(n.created_at)}</span>
                  </span>
                </DropdownItem>
              ))
            )}
          </div>
          <Link
            to="/app/notifications"
            onClick={() => close()}
            className="block border-t border-slate-100 px-3 py-2 text-center text-sm font-medium text-brand-600 hover:bg-slate-50"
          >
            View all
          </Link>
        </div>
      )}
    </Dropdown>
  );
}
