import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { notificationPreferencesApi } from "@/api/services/notifications";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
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
  { value: "sale_cancelled", label: "Sale cancelled" },
  { value: "large_sale", label: "Large sale" },
  { value: "large_discount", label: "Large discount" },
  { value: "payment_failed", label: "Payment failed" },
  { value: "payment_refunded", label: "Payment refunded" },
  { value: "purchase_approval_required", label: "Purchase approval required" },
  { value: "purchase_received", label: "Purchase order received" },
  { value: "purchase_cancelled", label: "Purchase order cancelled" },
  { value: "low_stock", label: "Low stock" },
  { value: "out_of_stock", label: "Out of stock" },
  { value: "return_approval_required", label: "Return requires approval" },
  { value: "high_value_return", label: "High-value return" },
  { value: "refund_completed", label: "Refund completed" },
  { value: "expense_approval_required", label: "Expense approval required" },
  { value: "expense_approved", label: "Expense approved" },
  { value: "expense_rejected", label: "Expense rejected" },
  { value: "accounting_integrity_alert", label: "Accounting integrity alert" },
  { value: "promotion_ending_soon", label: "Promotion ending soon" },
  { value: "coupon_near_limit", label: "Coupon near limit" },
  { value: "security_alert", label: "Security alert" },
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
      <PageHeader title="Notifications for you" description="Only for you. Your team keeps their own." breadcrumbs={[{ label: "Notifications", to: "/app/notifications" }, { label: "Preferences" }]} />

      <Card>
        <CardHeader title="When" />
        <CardBody className="flex flex-col gap-1">
          <Switch label="Quiet hours" description="Only what is urgent gets through" checked={data.settings.quiet_hours_enabled} onChange={(v) => updateSettings.mutate({ quiet_hours_enabled: v })} />
          {data.settings.quiet_hours_enabled && (
            <div className="grid grid-cols-2 gap-4 py-2 pl-1 sm:w-80">
              <Input label="Start" type="time" value={data.settings.quiet_hours_start ?? ""} onChange={(e) => updateSettings.mutate({ quiet_hours_start: e.target.value })} />
              <Input label="End" type="time" value={data.settings.quiet_hours_end ?? ""} onChange={(e) => updateSettings.mutate({ quiet_hours_end: e.target.value })} />
            </div>
          )}
          <Switch label="One email a day" description="Instead of an email for each thing" checked={data.settings.daily_digest_enabled} onChange={(v) => updateSettings.mutate({ daily_digest_enabled: v })} />
          <Switch label="One email a week" description="What happened in the shop" checked={data.settings.weekly_digest_enabled} onChange={(v) => updateSettings.mutate({ weekly_digest_enabled: v })} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="What, and how" />
        <CardBody>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
              <tr><th className="py-2.5">Tell me about</th><th className="w-24 py-2.5 text-center">In the app</th><th className="w-24 py-2.5 text-center">By email</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {LIVE_EVENT_TYPES.map((t) => {
                const pref = byType.get(t.value) ?? { notification_type: t.value, in_app_enabled: true, email_enabled: true, push_enabled: false };
                return (
                  <tr key={t.value}>
                    <td className="py-2.5">{t.label}</td>
                    {(["in_app_enabled", "email_enabled"] as const).map((field) => (
                      <td key={field} className="py-1.5 text-center">
                        <input
                          type="checkbox"
                          aria-label={`${t.label}, ${field === "email_enabled" ? "by email" : "in the app"}`}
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
