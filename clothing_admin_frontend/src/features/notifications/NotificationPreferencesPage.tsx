import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { notificationPreferencesApi } from "@/api/services/notifications";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { friendlyErrorMessage } from "@/utils/apiError";
import type { NotificationTypePreference } from "@/types/notifications";

/** apps.notifications.constants.LIVE_EVENT_TYPES -- the only types any
 * live event actually emits today (see that constant's own docstring
 * and docs/notifications/NOTIFICATION_TYPES.md); customizing a
 * catalog-only type would be a toggle that visibly does nothing, so
 * only these are offered here. */
const LIVE_EVENT_TYPES: { value: string; label: string }[] = [
  { value: "sale_cancelled", label: "Sale Cancelled" },
  { value: "large_sale", label: "Large Sale" },
  { value: "large_discount", label: "Large Discount" },
  { value: "payment_failed", label: "Payment Failed" },
  { value: "payment_refunded", label: "Payment Refunded" },
  { value: "purchase_approval_required", label: "Purchase Approval Required" },
  { value: "purchase_received", label: "Purchase Order Received" },
  { value: "purchase_cancelled", label: "Purchase Order Cancelled" },
  { value: "low_stock", label: "Low Stock" },
  { value: "out_of_stock", label: "Out of Stock" },
  { value: "return_approval_required", label: "Return Requires Approval" },
  { value: "high_value_return", label: "High-Value Return" },
  { value: "refund_completed", label: "Refund Completed" },
  { value: "expense_approval_required", label: "Expense Approval Required" },
  { value: "expense_approved", label: "Expense Approved" },
  { value: "expense_rejected", label: "Expense Rejected" },
  { value: "accounting_integrity_alert", label: "Accounting Integrity Alert" },
  { value: "promotion_ending_soon", label: "Promotion Ending Soon" },
  { value: "coupon_near_limit", label: "Coupon Near Limit" },
  { value: "security_alert", label: "Security Alert" },
];

export function NotificationPreferencesPage() {
  const queryClient = useQueryClient();
  const { push } = useToast();

  const { data, isLoading } = useQuery({ queryKey: ["notification-preferences"], queryFn: () => notificationPreferencesApi.get() });

  const updateSettings = useMutation({
    mutationFn: (patch: Parameters<typeof notificationPreferencesApi.updateSettings>[0]) => notificationPreferencesApi.updateSettings(patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notification-preferences"] });
      push({ variant: "success", title: "Preferences updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update preferences", description: friendlyErrorMessage(err) }),
  });

  const updateType = useMutation({
    mutationFn: ({ type, patch }: { type: string; patch: Partial<NotificationTypePreference> }) => notificationPreferencesApi.updateTypePreference(type, patch),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["notification-preferences"] }),
    onError: (err) => push({ variant: "error", title: "Couldn't update", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !data) return <FullPageSpinner />;
  const byType = new Map(data.type_preferences.map((p) => [p.notification_type, p]));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Notification Preferences" breadcrumbs={[{ label: "Notifications", to: "/app/notifications" }, { label: "Preferences" }]} />

      <Card>
        <CardHeader title="General" />
        <CardBody className="flex flex-col gap-1">
          <Switch label="Quiet Hours" description="Suppress non-urgent notifications during these hours" checked={data.settings.quiet_hours_enabled} onChange={(v) => updateSettings.mutate({ quiet_hours_enabled: v })} />
          {data.settings.quiet_hours_enabled && (
            <div className="grid grid-cols-2 gap-4 py-2 pl-1 sm:w-80">
              <Input label="Start" type="time" value={data.settings.quiet_hours_start ?? ""} onChange={(e) => updateSettings.mutate({ quiet_hours_start: e.target.value })} />
              <Input label="End" type="time" value={data.settings.quiet_hours_end ?? ""} onChange={(e) => updateSettings.mutate({ quiet_hours_end: e.target.value })} />
            </div>
          )}
          <Switch label="Daily Digest" description="One summary email per day instead of individual emails" checked={data.settings.daily_digest_enabled} onChange={(v) => updateSettings.mutate({ daily_digest_enabled: v })} />
          <Switch label="Weekly Digest" description="One summary email per week" checked={data.settings.weekly_digest_enabled} onChange={(v) => updateSettings.mutate({ weekly_digest_enabled: v })} />
          <div className="w-48 pt-2">
            <Select label="Language" options={[{ value: "en", label: "English" }]} value={data.settings.language} onChange={(e) => updateSettings.mutate({ language: e.target.value })} />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="By Notification Type" description="Choose which channels each type of notification uses." />
        <CardBody>
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400">
              <tr><th className="py-1.5">Type</th><th className="py-1.5">In-App</th><th className="py-1.5">Email</th><th className="py-1.5">Push</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {LIVE_EVENT_TYPES.map((t) => {
                const pref = byType.get(t.value) ?? { notification_type: t.value, in_app_enabled: true, email_enabled: true, push_enabled: false };
                return (
                  <tr key={t.value}>
                    <td className="py-1.5">{t.label}</td>
                    {(["in_app_enabled", "email_enabled", "push_enabled"] as const).map((field) => (
                      <td key={field} className="py-1.5">
                        <input
                          type="checkbox"
                          checked={pref[field]}
                          onChange={(e) => updateType.mutate({ type: t.value, patch: { [field]: e.target.checked } })}
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}
