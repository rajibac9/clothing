import { useMutation, useQueryClient } from "@tanstack/react-query";
import { MapPin, MessageCircle, Phone } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { onlineOrdersApi } from "@/api/services/website";
import { PageHeader } from "@/components/layout/PageHeader";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { Alert } from "@/components/ui/Alert";
import { Badge, type BadgeStatus } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { ShipmentPanel } from "@/features/shipping/ShipmentPanel";
import { PARCEL } from "@/features/shipping/shipping";
import { useOrderCounts } from "@/hooks/useOrderCounts";
import { useUrlState } from "@/hooks/useUrlState";
import { Can } from "@/permissions/Can";
import type { OnlineOrder, OnlineOrderStage } from "@/types/website";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatMoney, formatRelative } from "@/utils/format";

const STAGES: Record<OnlineOrderStage, { label: string; status: BadgeStatus }> = {
  unpaid: { label: "Not paid yet", status: "neutral" },
  received: { label: "Call to confirm", status: "warning" },
  accepted: { label: "Confirmed", status: "info" },
  sent: { label: "Sent", status: "success" },
  cancelled: { label: "Cancelled", status: "danger" },
  expired: { label: "Not confirmed in time", status: "neutral" },
};

/** The parcel says more than the order once there is one. */
function StageBadge({ order: o }: { order: OnlineOrder }) {
  const shown = o.parcel && (o.stage === "accepted" || o.stage === "sent") ? PARCEL[o.parcel.state] : STAGES[o.stage];
  return <Badge status={shown.status}>{shown.label}</Badge>;
}

const EMPTY: Record<string, { title: string; description?: string }> = {
  waiting: { title: "Nobody is waiting", description: "New orders from the website appear here." },
  send: { title: "Nothing to send", description: "Orders you confirmed appear here until the rider has them." },
  unpaid: { title: "Nobody is paying right now", description: "Orders waiting for a QR payment stay here for a few minutes, then go away by themselves." },
  back: { title: "No money to send back", description: "Orders that were cancelled after the shopper paid appear here until the refund is recorded." },
  all: { title: "No website orders yet" },
};

/**
 * Orders from the website. The shopper proved an email, never a phone, so
 * somebody calls before anything is sent: accepting keeps the stock for them,
 * and an order nobody accepts in time gives it back by itself.
 */
export function EcommerceOrdersPage() {
  const [tab, setTab] = useUrlState("tab", "waiting", "list");
  const [open, setOpen] = useState<OnlineOrder | null>(null);
  const counts = useOrderCounts();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Website orders" description="Call the shopper, confirm, then send it with a courier." />
      <Tabs
        items={[
          { key: "waiting", label: "Waiting for a call", count: counts.waiting },
          { key: "send", label: "To send", count: counts.to_send },
          { key: "unpaid", label: "Not paid yet" },
          { key: "back", label: "Money to send back", count: counts.to_return || undefined },
          { key: "all", label: "All" },
        ]}
        active={tab}
        onChange={setTab}
      />
      <ResourceListPage<OnlineOrder>
        key={tab}
        queryKey={`online-orders-${tab}`}
        listFn={(params) => onlineOrdersApi.list({ ...params, waiting: tab === "waiting" ? "true" : undefined, to_send: tab === "send" ? "true" : undefined, unpaid: tab === "unpaid" ? "true" : undefined, to_return: tab === "back" ? "true" : undefined })}
        rowKey={(o) => o.id}
        onRowClick={setOpen}
        searchPlaceholder="Name, phone, email or order number"
        emptyTitle={EMPTY[tab].title}
        emptyDescription={EMPTY[tab].description}
        columns={[
          { key: "order_number", header: "Order", render: (o) => <span className="font-medium text-slate-900">{o.order_number}</span> },
          { key: "customer_name", header: "Shopper", render: (o) => o.customer_name },
          { key: "phone", header: "Phone", render: (o) => o.phone },
          { key: "zone_label", header: "Goes to", render: (o) => [o.shipping_address.area, o.shipping_address.district].filter(Boolean).join(", ") || o.zone_label },
          tab === "back"
            ? { key: "to_return", header: "To send back", numeric: true, render: (o) => <span className="font-semibold text-slate-900">{formatMoney(o.to_return)}</span> }
            : { key: "total_amount", header: "Total", numeric: true, render: (o) => formatMoney(o.total_amount) },
          { key: "stage", header: "Status", render: (o) => <StageBadge order={o} /> },
          {
            key: "created_at",
            header: tab === "waiting" ? "Held until" : "Ordered",
            render: (o) => (tab !== "waiting" ? formatDateTime(o.created_at) : Number(o.paid_so_far) > 0 ? "Paid: until you decide" : formatRelative(o.hold_expires_at)),
          },
        ]}
      />
      {open && <OrderModal key={open.id} order={open} onClose={() => setOpen(null)} onChange={setOpen} />}
    </div>
  );
}

function OrderModal({ order, onClose, onChange }: { order: OnlineOrder; onClose: () => void; onChange: (o: OnlineOrder) => void }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [declining, setDeclining] = useState(false);

  const decide = useMutation({
    mutationFn: (accept: boolean) => (accept ? onlineOrdersApi.accept(order.id) : onlineOrdersApi.decline(order.id)),
    onSuccess: (saved, accept) => {
      onChange(saved);
      push({ variant: "success", title: accept ? "Order confirmed. The shopper has been emailed." : "Order cancelled. The stock is back on sale." });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't change the order", description: friendlyErrorMessage(err) }),
    onSettled: () => {
      setDeclining(false);
      void queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("online-orders") });
    },
  });

  // Sending it changes the order too: its stage, and which list it belongs in.
  const refresh = async () => {
    void queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("online-orders") });
    onChange(await onlineOrdersApi.get(order.id));
  };

  const a = order.shipping_address;
  const place = [a.tole, a.area, a.ward ? `Ward ${a.ward}` : null, a.municipality, a.district, a.province].filter(Boolean).join(", ");
  const waiting = order.stage === "received";
  const kept = Number(order.paid_so_far);

  return (
    <>
      <Modal
        open={!declining}
        onClose={onClose}
        title={order.order_number}
        description={`Ordered ${formatDateTime(order.created_at)}${order.store ? ` on ${order.store}` : ""}`}
        size="lg"
        footer={
          <>
            {(waiting || order.stage === "accepted" || order.stage === "unpaid") && (
              <Can code={PERMISSIONS.order.cancel}>
                <Button variant="outline" disabled={Boolean(order.parcel)} title={order.parcel ? "A courier has it: cancel the parcel first" : undefined} onClick={() => setDeclining(true)}>
                  Cancel order
                </Button>
              </Can>
            )}
            {waiting && (
              <Can code={PERMISSIONS.order.confirm}>
                <Button loading={decide.isPending} onClick={() => decide.mutate(true)}>
                  I called, confirm it
                </Button>
              </Can>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-5 text-sm text-slate-700">
          <div className="flex flex-wrap items-center gap-3">
            <StageBadge order={order} />
            <Link to={`/app/sales/${order.sales_order_id}`} className="font-medium text-brand-600 hover:underline">
              Open the sales order
            </Link>
          </div>
          {waiting && (
            <Alert variant="warning" title="Call before you confirm">
              {order.payment_method === "advance" && "This area pays before delivery: tell the shopper how to pay. "}
              The phone number is not checked.{" "}
              {kept > 0
                ? `They paid ${formatMoney(kept)}, so the pieces stay theirs until you confirm or cancel.`
                : `The pieces are kept until ${formatDateTime(order.hold_expires_at)}, then go back on sale.`}
            </Alert>
          )}
          {order.stage === "unpaid" && (
            <Alert variant="info" title="They are paying now">
              {formatMoney(order.pay_now)} by QR. If it doesn't arrive by {formatDateTime(order.hold_expires_at)}, the order goes away and the pieces go back on sale.
            </Alert>
          )}
          {Number(order.to_return) > 0 && (
            <Alert variant="danger" title={`Send ${formatMoney(order.to_return)} back`}>
              The order was cancelled after they paid. Send the money from your bank, then record the refund on the sales order's payment.
            </Alert>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="font-medium text-slate-900">{order.customer_name}</p>
              <p>{place}</p>
              {a.landmark && <p>Near {a.landmark}</p>}
              <p className="mt-1 text-slate-500">{order.email}</p>
              {order.note && <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2">“{order.note}”</p>}
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <a href={`tel:+977${order.phone}`} className="inline-flex items-center gap-2 text-base font-semibold text-brand-600 hover:underline">
                <Phone className="h-4 w-4" /> {order.phone}
              </a>
              <a href={`https://wa.me/977${order.phone}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-brand-600 hover:underline">
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
              {a.latitude != null && a.longitude != null && (
                <a href={`https://www.google.com/maps?q=${a.latitude},${a.longitude}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-brand-600 hover:underline">
                  <MapPin className="h-4 w-4" /> Their door on the map
                </a>
              )}
            </div>
          </div>
          <ul className="divide-y divide-slate-100 border-y border-slate-100">
            {order.lines.map((line) => (
              <li key={line.sku} className="flex justify-between gap-4 py-2">
                <span>
                  {line.quantity} × {line.name} <span className="text-xs text-slate-500">{line.sku}</span>
                </span>
                <span>{formatMoney(line.total)}</span>
              </li>
            ))}
            <li className="flex justify-between gap-4 py-2">
              <span>Delivery, {order.zone_label}</span>
              <span>{formatMoney(order.shipping_amount)}</span>
            </li>
            {kept > 0 && !order.paid && (
              <li className="flex justify-between gap-4 py-2">
                <span>Already paid</span>
                <span>{formatMoney(-kept)}</span>
              </li>
            )}
            <li className="flex justify-between gap-4 py-2 font-semibold text-slate-900">
              <span>{order.paid ? "Total, paid" : order.payment_method === "cod" ? "To collect in cash" : "To be paid before you send it"}</span>
              <span>{formatMoney(order.paid ? order.total_amount : Number(order.total_amount) - kept)}</span>
            </li>
          </ul>
          {(order.stage === "accepted" || order.stage === "sent") && (
            <ShipmentPanel salesOrderId={order.sales_order_id} onChange={() => void refresh().catch(() => undefined)} />
          )}
        </div>
      </Modal>
      <ConfirmDialog
        open={declining}
        title={`Cancel ${order.order_number}?`}
        description="The shopper is emailed that it was cancelled, and the pieces go back on sale."
        confirmLabel="Cancel the order"
        loading={decide.isPending}
        onConfirm={() => decide.mutate(false)}
        onCancel={() => setDeclining(false)}
      />
    </>
  );
}
