import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, ShoppingBag, Ticket } from "lucide-react";
import { useState } from "react";
import { useParams } from "react-router-dom";

import { couponsApi, promotionsApi } from "@/api/services/promotions";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { Panel } from "@/components/patterns/Panel";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Fact } from "@/components/ui/Fact";
import { Input } from "@/components/ui/Field";
import { Figure, Figures } from "@/components/ui/Figures";
import { Modal } from "@/components/ui/Modal";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Switch } from "@/components/ui/Switch";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "@/utils/format";
import { statusLabel } from "@/utils/statusVariant";

const STACKING: Record<string, string> = { stackable: "Yes", exclusive: "No, only this one", non_stackable: "No, only this one" };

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
  const [tab, setTab] = useUrlState("tab", "coupons", "list");
  const { can } = useCan();
  const [archiving, setArchiving] = useState(false);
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
      setArchiving(false);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't change it", description: friendlyErrorMessage(err) }),
  });

  const toggleCoupon = useMutation({
    mutationFn: ({ couponId, active }: { couponId: string; active: boolean }) => (active ? couponsApi.deactivate(couponId) : couponsApi.activate(couponId)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["coupons", id] });
      push({ variant: "success", title: "Code updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't change the code", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !promotion) return <FullPageSpinner />;
  const actions = availableActions(promotion.stored_status);
  const off = promotion.percentage ? `${formatNumber(promotion.percentage)}%` : promotion.fixed_amount ? formatMoney(promotion.fixed_amount, promotion.currency) : "-";
  const least = Number(promotion.minimum_order_amount);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={promotion.name}
        breadcrumbs={[{ label: "Promotions", to: "/app/promotions" }, { label: promotion.name }]}
        description={
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <StatusBadge value={promotion.status} />
            {promotion.description && <span>{promotion.description}</span>}
          </span>
        }
        action={
          <>
            {actions.canActivate && (
              <Can code={PERMISSIONS.promotion.activate}>
                <Button loading={transition.isPending} onClick={() => transition.mutate(promotionsApi.activate)}>
                  {promotion.stored_status === "paused" ? "Start again" : "Start it"}
                </Button>
              </Can>
            )}
            {actions.canPause && (
              <Can code={PERMISSIONS.promotion.pause}>
                <Button variant="outline" loading={transition.isPending} onClick={() => transition.mutate(promotionsApi.pause)}>
                  Pause
                </Button>
              </Can>
            )}
            <MoreMenu actions={[actions.canArchive && can(PERMISSIONS.promotion.archive) && { label: "Archive", danger: true, onClick: () => setArchiving(true) }]} />
          </>
        }
      />

      <Figures className="lg:grid-cols-4">
        <Figure label="Discount" value={off} note={least > 0 ? `On orders from ${formatMoney(least, promotion.currency)}` : "On any order"} />
        <Figure label="Used" value={formatNumber(promotion.usage_count)} note={promotion.usage_limit ? `Out of ${formatNumber(promotion.usage_limit)}` : "As often as people like"} />
        <Figure label="Starts" value={formatDate(promotion.start_at)} note={formatDate(promotion.start_at, "h:mm a")} />
        <Figure label="Ends" value={promotion.end_at ? formatDate(promotion.end_at) : "Never"} note={promotion.end_at ? formatDate(promotion.end_at, "h:mm a") : "Until you stop it"} />
      </Figures>

      <Tabs
        items={[
          { key: "coupons", label: "Coupon codes" },
          { key: "usage", label: "Orders that used it" },
          { key: "details", label: "Rules" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "details" && (
        <Card>
          <CardBody className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
            <Fact label="One customer can use it" value={promotion.usage_limit_per_customer ? `${promotion.usage_limit_per_customer} ${promotion.usage_limit_per_customer === 1 ? "time" : "times"}` : "As often as they like"} />
            <Fact label="Together with other promotions" value={STACKING[promotion.stacking_policy] ?? statusLabel(promotion.stacking_policy)} />
            <Fact label="Most it takes off" value={promotion.maximum_discount_amount ? formatMoney(promotion.maximum_discount_amount, promotion.currency) : "No limit"} />
            {promotion.code && <Fact label="Your own code for it" value={promotion.code} />}
          </CardBody>
        </Card>
      )}

      {tab === "coupons" && (
        <Panel
          title="Coupon codes"
          description="With a code, only customers who type it get the discount."
          icon={Ticket}
          rows={coupons?.results}
          empty={{ title: "No codes yet", description: "Without a code, every order that fits gets the discount." }}
          action={
            <Can code={PERMISSIONS.coupon.create}>
              <Button size="sm" variant="outline" onClick={() => setCouponModalOpen(true)}>
                <Plus className="h-4 w-4" /> Add code
              </Button>
            </Can>
          }
        >
          <ul className="divide-y divide-slate-100">
            {coupons?.results.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-3 text-sm">
                <div className="min-w-40 flex-1">
                  <p className="wide font-semibold tracking-wide text-slate-900">{c.code}</p>
                  <p className="text-[13px] text-slate-500">{c.expires_at ? `Until ${formatDateTime(c.expires_at)}` : "No end date"}</p>
                </div>
                <span className="text-slate-600">
                  Used {formatNumber(c.usage_count)}
                  {c.usage_limit ? ` of ${formatNumber(c.usage_limit)}` : ` ${c.usage_count === 1 ? "time" : "times"}`}
                </span>
                <Can code={PERMISSIONS.coupon.update} fallback={<StatusBadge value={c.is_active ? "active" : "inactive"} />}>
                  <Switch checked={c.is_active} onChange={() => toggleCoupon.mutate({ couponId: c.id, active: c.is_active })} label={`${c.code} can be used`} hideLabel />
                </Can>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {tab === "usage" && (
        <Panel title="Orders that used it" icon={ShoppingBag} rows={usage?.results} empty={{ title: "No order has used it yet" }}>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
              <tr>
                <th className="py-2.5">Order</th>
                <th className="py-2.5">Code</th>
                <th className="py-2.5">Date</th>
                <th className="py-2.5 text-right">Discount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {usage?.results.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 font-medium text-slate-900">{u.sales_order_number}</td>
                  <td className="py-2.5">{u.coupon_code || "-"}</td>
                  <td className="py-2.5">{formatDateTime(u.used_at)}</td>
                  <td className="py-2.5 text-right">{formatMoney(u.discount_amount, promotion.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      <ConfirmDialog
        open={archiving}
        title="Archive this promotion?"
        description="It stops for good and leaves your list. Orders that used it keep their discount."
        loading={transition.isPending}
        onCancel={() => setArchiving(false)}
        onConfirm={() => transition.mutate(promotionsApi.archive)}
      />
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
      push({ variant: "success", title: "Code added" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add the code", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal open onClose={onClose} title="Add a code" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!code} loading={mutation.isPending} onClick={() => mutation.mutate()}>Add code</Button></>}>
      <div className="flex flex-col gap-4">
        <Input label="Code" required placeholder="DASHAIN10" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        <Input label="How often it can be used" type="number" min="1" hint="Leave it empty for no limit" value={usageLimit} onChange={(e) => setUsageLimit(e.target.value)} />
        <Input label="Works until" type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
      </div>
    </Modal>
  );
}
