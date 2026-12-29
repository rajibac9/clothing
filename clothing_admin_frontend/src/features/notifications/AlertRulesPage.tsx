import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";

import { alertRulesApi } from "@/api/services/notifications";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatNumber } from "@/utils/format";
import { statusLabel } from "@/utils/statusVariant";
import type { AlertRuleInput } from "@/types/notifications";

const EVENT_TYPE_OPTIONS = [
  { value: "large_sale", label: "A large sale" },
  { value: "large_discount", label: "A large discount" },
  { value: "low_stock", label: "Stock that runs low" },
  { value: "out_of_stock", label: "Something sold out" },
  { value: "purchase_approval_required", label: "A purchase to approve" },
  { value: "return_approval_required", label: "A return to approve" },
  { value: "high_value_return", label: "A large return" },
  { value: "expense_approval_required", label: "An expense to approve" },
];
/** The two ways that work. */
const CHANNELS = [
  { value: "in_app", label: "In the app" },
  { value: "email", label: "By email" },
];
/** Whoever has this right is told. */
const WHO = [
  { value: "sales.order.view", label: "Everybody who sees orders" },
  { value: "inventory.stock.view", label: "Everybody who sees stock" },
  { value: "purchasing.purchase_order.approve", label: "Whoever approves purchases" },
  { value: "returns.return.approve", label: "Whoever approves returns" },
  { value: "expenses.expense.approve", label: "Whoever approves expenses" },
  { value: "roles.role.update", label: "Whoever manages the team" },
];
const COMPARISON_OPTIONS = [
  { value: "gte", label: "at least" },
  { value: "gt", label: "more than" },
  { value: "lte", label: "at most" },
  { value: "lt", label: "less than" },
  { value: "eq", label: "exactly" },
];
const wordOf = (options: { value: string; label: string }[], value: string) => options.find((o) => o.value === value)?.label ?? statusLabel(value);

export function AlertRulesPage() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<AlertRuleInput & { name: string; event_type: string; recipient_permission_code: string; channels: string[] }>({
    name: "",
    event_type: "large_sale",
    recipient_permission_code: "sales.order.view",
    channels: ["in_app"],
    comparison: "gte",
    severity: "warning",
    priority: "normal",
  });

  const { data, isLoading } = useQuery({ queryKey: ["alert-rules"], queryFn: () => alertRulesApi.list({ page_size: 100 }) });

  const create = useMutation({
    mutationFn: () => alertRulesApi.create(form),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["alert-rules"] });
      push({ variant: "success", title: "Alert rule created" });
      setModalOpen(false);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create rule", description: friendlyErrorMessage(err) }),
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => alertRulesApi.update(id, { is_active: !active }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["alert-rules"] });
      push({ variant: "success", title: "Rule updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update rule", description: friendlyErrorMessage(err) }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => alertRulesApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["alert-rules"] });
      push({ variant: "success", title: "Rule removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove rule", description: friendlyErrorMessage(err) }),
  });

  const toggleChannel = (channel: string) => {
    setForm((f) => ({ ...f, channels: f.channels.includes(channel) ? f.channels.filter((c) => c !== channel) : [...f.channels, channel] }));
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="When to tell me" description="The app already tells you about new orders and stock that runs low. Add what else matters to you."
        breadcrumbs={[{ label: "Notifications", to: "/app/notifications" }, { label: "When to tell me" }]}
        action={<Can code={PERMISSIONS.notificationRule.create}><Button onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> Add an alert</Button></Can>}
      />

      <Card>
        <CardBody>
          {isLoading ? (
            <TableSkeleton cols={5} />
          ) : !data?.results.length ? (
            <NoneYet>Nothing added yet. You still hear about new orders and low stock.</NoneYet>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium"><tr><th className="py-2.5">Name</th><th className="py-2.5">When there is</th><th className="py-2.5">How much</th><th className="py-2.5">How</th><th className="py-2.5">Active</th><th className="py-2.5" /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 font-medium text-slate-900">{r.name}</td>
                    <td className="py-2.5">{wordOf(EVENT_TYPE_OPTIONS, r.event_type)}</td>
                    <td className="py-2.5">{r.threshold_value ? `${wordOf(COMPARISON_OPTIONS, r.comparison)} ${formatNumber(r.threshold_value)}` : "Always"}</td>
                    <td className="py-2.5">{r.channels.map((ch) => wordOf(CHANNELS, ch)).join(", ")}</td>
                    <td className="py-2.5">
                      <Can code={PERMISSIONS.notificationRule.update} fallback={<StatusBadge value={r.is_active ? "active" : "inactive"} />}>
                        <button type="button" onClick={() => toggle.mutate({ id: r.id, active: r.is_active })} className="text-xs font-medium text-brand-600 hover:underline">
                          {r.is_active ? "Switch off" : "Switch on"}
                        </button>
                      </Can>
                    </td>
                    <td className="py-2.5 text-right">
                      <Can code={PERMISSIONS.notificationRule.delete}>
                        <RemoveButton what={r.name} onRemove={() => remove.mutate(r.id)} />
                      </Can>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New alert"
        size="lg"
        footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!form.name || !form.channels.length} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          <Select label="When there is" options={EVENT_TYPE_OPTIONS} value={form.event_type} onChange={(e) => setForm((f) => ({ ...f, event_type: e.target.value }))} />
          <Select label="And it is" options={COMPARISON_OPTIONS} value={form.comparison} onChange={(e) => setForm((f) => ({ ...f, comparison: e.target.value }))} />
          <Input label="This much" type="number" step="0.01" value={form.threshold_value ?? ""} onChange={(e) => setForm((f) => ({ ...f, threshold_value: e.target.value || null }))} />
          <Select label="Tell" options={WHO} value={form.recipient_permission_code} onChange={(e) => setForm((f) => ({ ...f, recipient_permission_code: e.target.value }))} />
          <Input label="Not again for (minutes)" type="number" value={form.cooldown_minutes ?? 0} onChange={(e) => setForm((f) => ({ ...f, cooldown_minutes: Number(e.target.value) }))} />
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-sm font-medium text-slate-700">How</p>
            <div className="flex flex-wrap gap-3">
              {CHANNELS.map((c) => (
                <label key={c.value} className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={form.channels.includes(c.value)} onChange={() => toggleChannel(c.value)} /> {c.label}
                </label>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
