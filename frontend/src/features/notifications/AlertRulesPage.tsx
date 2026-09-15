import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { alertRulesApi } from "@/api/services/notifications";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import type { AlertRuleInput } from "@/types/notifications";

const EVENT_TYPE_OPTIONS = [
  { value: "large_sale", label: "Large Sale" },
  { value: "large_discount", label: "Large Discount" },
  { value: "low_stock", label: "Low Stock" },
  { value: "out_of_stock", label: "Out of Stock" },
  { value: "purchase_approval_required", label: "Purchase Approval Required" },
  { value: "return_approval_required", label: "Return Requires Approval" },
  { value: "high_value_return", label: "High-Value Return" },
  { value: "expense_approval_required", label: "Expense Approval Required" },
];
const CHANNEL_OPTIONS = ["in_app", "email", "push", "sms", "whatsapp"];
const COMPARISON_OPTIONS = [
  { value: "gte", label: ">= (at least)" },
  { value: "gt", label: "> (more than)" },
  { value: "lte", label: "<= (at most)" },
  { value: "lt", label: "< (less than)" },
  { value: "eq", label: "== (exactly)" },
];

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
        title="Alert Rules"
        breadcrumbs={[{ label: "Notifications", to: "/app/notifications" }, { label: "Alert Rules" }]}
        action={<Can code={PERMISSIONS.notificationRule.create}><Button onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Rule</Button></Can>}
      />

      <Card>
        <CardBody>
          {isLoading ? (
            <TableSkeleton cols={5} />
          ) : !data?.results.length ? (
            <p className="py-6 text-center text-sm text-slate-500">No custom alert rules yet -- built-in defaults still apply.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400"><tr><th className="py-1.5">Name</th><th className="py-1.5">Event</th><th className="py-1.5">Threshold</th><th className="py-1.5">Channels</th><th className="py-1.5">Active</th><th className="py-1.5" /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1.5 font-medium text-slate-900">{r.name}</td>
                    <td className="py-1.5 capitalize">{r.event_type.replace(/_/g, " ")}</td>
                    <td className="py-1.5">{r.threshold_value ? `${r.comparison} ${r.threshold_value}` : "-"}</td>
                    <td className="py-1.5">{r.channels.join(", ")}</td>
                    <td className="py-1.5">
                      <Can code={PERMISSIONS.notificationRule.update} fallback={<Badge status={r.is_active ? "success" : "neutral"}>{r.is_active ? "Active" : "Inactive"}</Badge>}>
                        <button type="button" onClick={() => toggle.mutate({ id: r.id, active: r.is_active })} className="text-xs font-medium text-brand-600 hover:underline">
                          {r.is_active ? "Deactivate" : "Activate"}
                        </button>
                      </Can>
                    </td>
                    <td className="py-1.5 text-right">
                      <Can code={PERMISSIONS.notificationRule.delete}>
                        <button type="button" onClick={() => remove.mutate(r.id)} className="text-slate-400 hover:text-danger-600"><Trash2 className="h-4 w-4" /></button>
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
        title="New Alert Rule"
        size="lg"
        footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!form.name || !form.channels.length} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          <Select label="Event Type" options={EVENT_TYPE_OPTIONS} value={form.event_type} onChange={(e) => setForm((f) => ({ ...f, event_type: e.target.value }))} />
          <Select label="Comparison" options={COMPARISON_OPTIONS} value={form.comparison} onChange={(e) => setForm((f) => ({ ...f, comparison: e.target.value }))} />
          <Input label="Threshold Value" type="number" step="0.01" value={form.threshold_value ?? ""} onChange={(e) => setForm((f) => ({ ...f, threshold_value: e.target.value || null }))} />
          <Input label="Recipient Permission Code" required hint="Whoever holds this permission is notified" value={form.recipient_permission_code} onChange={(e) => setForm((f) => ({ ...f, recipient_permission_code: e.target.value }))} />
          <Input label="Cooldown (minutes)" type="number" value={form.cooldown_minutes ?? 0} onChange={(e) => setForm((f) => ({ ...f, cooldown_minutes: Number(e.target.value) }))} />
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-sm font-medium text-slate-700">Channels</p>
            <div className="flex flex-wrap gap-3">
              {CHANNEL_OPTIONS.map((c) => (
                <label key={c} className="flex items-center gap-1.5 text-sm text-slate-700">
                  <input type="checkbox" checked={form.channels.includes(c)} onChange={() => toggleChannel(c)} /> {c}
                </label>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
