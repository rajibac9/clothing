import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useParams } from "react-router-dom";

import { couponsApi, promotionsApi } from "@/api/services/promotions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatMoney } from "@/utils/format";

function availableActions(storedStatus: string) {
  return {
    canActivate: storedStatus === "draft" || storedStatus === "paused",
    canPause: storedStatus === "active",
    canArchive: storedStatus !== "archived",
  };
}

export function PromotionDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [tab, setTab] = useUrlState("tab", "details", "list");
  const [couponModalOpen, setCouponModalOpen] = useState(false);

  const { data: promotion, isLoading } = useQuery({ queryKey: ["promotions", id], queryFn: () => promotionsApi.get(id!) });
  const { data: coupons } = useQuery({ queryKey: ["coupons", id], queryFn: () => couponsApi.list({ promotion: id, page_size: 100 }), enabled: tab === "coupons" });
  const { data: usage } = useQuery({ queryKey: ["promotion-usage", id], queryFn: () => promotionsApi.usage(id!, { page_size: 25 }), enabled: tab === "usage" });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["promotions", id] });

  const transition = useMutation({
    mutationFn: (fn: (id: string) => Promise<unknown>) => fn(id!),
    onSuccess: () => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ["promotions"] });
      push({ variant: "success", title: "Promotion updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update promotion", description: friendlyErrorMessage(err) }),
  });

  const toggleCoupon = useMutation({
    mutationFn: ({ couponId, active }: { couponId: string; active: boolean }) => (active ? couponsApi.deactivate(couponId) : couponsApi.activate(couponId)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["coupons", id] });
      push({ variant: "success", title: "Coupon updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update coupon", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !promotion) return <FullPageSpinner />;
  const actions = availableActions(promotion.stored_status);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={promotion.name}
        breadcrumbs={[{ label: "Promotions", to: "/app/promotions" }, { label: promotion.name }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={promotion.status} />
            {actions.canActivate && <Can code={PERMISSIONS.promotion.activate}><Button loading={transition.isPending} onClick={() => transition.mutate(promotionsApi.activate)}>Activate</Button></Can>}
            {actions.canPause && <Can code={PERMISSIONS.promotion.pause}><Button variant="outline" loading={transition.isPending} onClick={() => transition.mutate(promotionsApi.pause)}>Pause</Button></Can>}
            {actions.canArchive && <Can code={PERMISSIONS.promotion.archive}><Button variant="danger" loading={transition.isPending} onClick={() => transition.mutate(promotionsApi.archive)}>Archive</Button></Can>}
          </div>
        }
      />

      <Tabs items={[{ key: "details", label: "Details" }, { key: "coupons", label: "Coupons" }, { key: "usage", label: "Usage" }]} active={tab} onChange={setTab} />

      {tab === "details" && (
        <Card>
          <CardHeader title="Details" />
          <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Code" value={promotion.code || "-"} />
            <Field label="Type" value={promotion.promotion_type.replace(/_/g, " ")} />
            <Field label="Value" value={promotion.percentage ? `${promotion.percentage}%` : promotion.fixed_amount ? formatMoney(promotion.fixed_amount, promotion.currency) : "-"} />
            <Field label="Min. Order Amount" value={formatMoney(promotion.minimum_order_amount, promotion.currency)} />
            <Field label="Usage" value={`${promotion.usage_count}${promotion.usage_limit ? ` / ${promotion.usage_limit}` : " (unlimited)"}`} />
            <Field label="Per-customer Limit" value={promotion.usage_limit_per_customer ? String(promotion.usage_limit_per_customer) : "Unlimited"} />
            <Field label="Stacking" value={promotion.stacking_policy} />
            <Field label="Starts" value={formatDateTime(promotion.start_at)} />
            <Field label="Ends" value={promotion.end_at ? formatDateTime(promotion.end_at) : "No end date"} />
            {promotion.description && <Field label="Description" value={promotion.description} />}
          </CardBody>
        </Card>
      )}

      {tab === "coupons" && (
        <Card>
          <CardHeader title="Coupon Codes" action={<Can code={PERMISSIONS.coupon.create}><Button size="sm" onClick={() => setCouponModalOpen(true)}>Add Coupon</Button></Can>} />
          <CardBody>
            {!coupons?.results.length ? (
              <NoneYet>No coupon codes for this promotion yet.</NoneYet>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-slate-400">
                  <tr>
                    <th className="py-1.5">Code</th>
                    <th className="py-1.5">Usage</th>
                    <th className="py-1.5">Expires</th>
                    <th className="py-1.5">Active</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {coupons.results.map((c) => (
                    <tr key={c.id}>
                      <td className="py-1.5 font-medium text-slate-900">{c.code}</td>
                      <td className="py-1.5">{c.usage_count}{c.usage_limit ? ` / ${c.usage_limit}` : ""}</td>
                      <td className="py-1.5">{c.expires_at ? formatDateTime(c.expires_at) : "-"}</td>
                      <td className="py-1.5">
                        <Can code={PERMISSIONS.coupon.update} fallback={<Badge status={c.is_active ? "success" : "neutral"}>{c.is_active ? "Active" : "Inactive"}</Badge>}>
                          <button
                            type="button"
                            onClick={() => toggleCoupon.mutate({ couponId: c.id, active: c.is_active })}
                            className="text-xs font-medium text-brand-600 hover:underline"
                          >
                            {c.is_active ? "Deactivate" : "Activate"}
                          </button>
                        </Can>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardBody>
        </Card>
      )}

      {tab === "usage" && (
        <Card>
          <CardHeader title="Usage History" />
          <CardBody>
            {!usage?.results.length ? (
              <p className="py-6 text-center text-sm text-slate-500">Not used on any order yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-slate-400">
                  <tr>
                    <th className="py-1.5">Order</th>
                    <th className="py-1.5">Discount</th>
                    <th className="py-1.5">Coupon</th>
                    <th className="py-1.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usage.results.map((u) => (
                    <tr key={u.id}>
                      <td className="py-1.5 font-medium text-slate-900">{u.sales_order_number}</td>
                      <td className="py-1.5">{formatMoney(u.discount_amount, promotion.currency)}</td>
                      <td className="py-1.5">{u.coupon_code || "-"}</td>
                      <td className="py-1.5">{formatDateTime(u.used_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardBody>
        </Card>
      )}

      {couponModalOpen && (
        <AddCouponModal
          promotionId={promotion.id}
          onClose={() => setCouponModalOpen(false)}
          onAdded={() => {
            void queryClient.invalidateQueries({ queryKey: ["coupons", id] });
            setCouponModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function AddCouponModal({ promotionId, onClose, onAdded }: { promotionId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [code, setCode] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  const mutation = useMutation({
    mutationFn: () =>
      couponsApi.create({
        promotion_id: promotionId,
        code,
        usage_limit: usageLimit ? Number(usageLimit) : null,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
      }),
    onSuccess: () => {
      onAdded();
      push({ variant: "success", title: "Coupon created" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create coupon", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal open onClose={onClose} title="Add Coupon Code" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!code} loading={mutation.isPending} onClick={() => mutation.mutate()}>Create</Button></>}>
      <div className="flex flex-col gap-4">
        <Input label="Code" required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        <Input label="Usage Limit" type="number" hint="Blank = unlimited" value={usageLimit} onChange={(e) => setUsageLimit(e.target.value)} />
        <Input label="Expires At" type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
      </div>
    </Modal>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-slate-400">{label}</p>
      <p className="text-sm text-slate-800">{value}</p>
    </div>
  );
}
