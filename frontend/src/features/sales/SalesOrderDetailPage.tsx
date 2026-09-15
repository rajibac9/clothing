import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { fulfillmentsApi, salesApi } from "@/api/services/sales";
import { paymentsApi } from "@/api/services/payments";
import { warehousesApi } from "@/api/services/org";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProductPicker } from "@/components/patterns/ProductPicker";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

/**
 * Mirrors apps.sales.services.sales_orders.VALID_SO_TRANSITIONS exactly
 * (draft -> confirmed|cancelled, confirmed/processing -> cancelled,
 * fulfilled -> closed) -- UX only, the backend re-validates and rejects
 * any transition attempted out of turn regardless of what this shows.
 */
function availableActions(status: string) {
  return {
    canConfirm: status === "draft",
    canCancel: ["draft", "confirmed", "processing"].includes(status),
    canClose: status === "fulfilled",
    canFulfill: ["confirmed", "partially_fulfilled"].includes(status),
  };
}

export function SalesOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [tab, setTab] = useState("lines");
  const [confirmingAction, setConfirmingAction] = useState<"confirm" | "cancel" | "close" | null>(null);
  const [fulfillModalOpen, setFulfillModalOpen] = useState(false);

  const { data: order, isLoading } = useQuery({ queryKey: ["sales-orders", id], queryFn: () => salesApi.get(id!) });
  const { data: fulfillments } = useQuery({
    queryKey: ["sales-fulfillments", id],
    queryFn: () => fulfillmentsApi.list({ sales_order: id }),
    enabled: tab === "fulfillments",
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["sales-orders", id] });
    void queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
    void queryClient.invalidateQueries({ queryKey: ["sales-fulfillments", id] });
  };

  const transition = useMutation({
    mutationFn: (fn: (id: string) => Promise<unknown>) => fn(id!),
    onSuccess: (_data, fn) => {
      invalidate();
      push({ variant: "success", title: "Order updated" });
      setConfirmingAction(null);
      void fn;
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update order", description: friendlyErrorMessage(err) }),
  });

  const removeLine = useMutation({
    mutationFn: (lineId: number) => salesApi.removeLine(id!, lineId),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Line removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove line", description: friendlyErrorMessage(err) }),
  });

  const recordPayment = useMutation({
    mutationFn: () => paymentsApi.getOrCreateForOrder(id!),
    onSuccess: (payment) => navigate(`/app/payments/${payment.id}`),
    onError: (err) => push({ variant: "error", title: "Couldn't open payment", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !order) return <FullPageSpinner />;

  const actions = availableActions(order.status);
  const actionMap = { confirm: salesApi.confirm, cancel: salesApi.cancel, close: salesApi.close };
  const actionCopy = {
    confirm: { title: "Confirm this order?", description: "Confirming locks pricing and allows fulfillment to begin.", destructive: false, confirmLabel: "Confirm Order" },
    cancel: { title: "Cancel this order?", description: "This cannot be undone once any quantity has been fulfilled.", destructive: true, confirmLabel: "Cancel Order" },
    close: { title: "Close this order?", description: "Closing marks this order as fully complete.", destructive: false, confirmLabel: "Close Order" },
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={order.order_number}
        breadcrumbs={[{ label: "Sales", to: "/app/sales" }, { label: order.order_number }]}
        action={
          <div className="flex items-center gap-2">
            <Badge status={statusVariant(order.status)}>{order.status.replace(/_/g, " ")}</Badge>
            <Can code={PERMISSIONS.payment.create}>
              <Button variant="outline" loading={recordPayment.isPending} onClick={() => recordPayment.mutate()}>
                Record Payment
              </Button>
            </Can>
            <Can code={PERMISSIONS.returnRecord.create}>
              <Button variant="outline" onClick={() => navigate(`/app/sales/returns/new?sales_order_id=${order.id}`)}>
                Create Return
              </Button>
            </Can>
            {actions.canFulfill && (
              <Can code={PERMISSIONS.fulfillment.create}>
                <Button variant="outline" onClick={() => setFulfillModalOpen(true)}>
                  Fulfill
                </Button>
              </Can>
            )}
            {actions.canConfirm && (
              <Can code={PERMISSIONS.order.confirm}>
                <Button onClick={() => setConfirmingAction("confirm")}>Confirm</Button>
              </Can>
            )}
            {actions.canClose && (
              <Can code={PERMISSIONS.order.close}>
                <Button onClick={() => setConfirmingAction("close")}>Close</Button>
              </Can>
            )}
            {actions.canCancel && (
              <Can code={PERMISSIONS.order.cancel}>
                <Button variant="danger" onClick={() => setConfirmingAction("cancel")}>
                  Cancel
                </Button>
              </Can>
            )}
          </div>
        }
      />

      <Card>
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Customer" value={order.customer_name_snapshot || "Walk-in"} />
          <Field label="Branch" value={order.branch_name ?? "-"} />
          <Field label="Warehouse" value={order.warehouse_name} />
          <Field label="Order Date" value={formatDateTime(order.order_date)} />
          <Field label="Reference" value={order.customer_reference || "-"} />
          <Field label="Created By" value={order.created_by_email ?? "-"} />
          {order.confirmed_at && <Field label="Confirmed" value={formatDateTime(order.confirmed_at)} />}
          {order.cancelled_at && <Field label="Cancelled" value={formatDateTime(order.cancelled_at)} />}
        </CardBody>
      </Card>

      <Tabs
        items={[
          { key: "lines", label: "Lines", count: order.lines.length },
          { key: "fulfillments", label: "Fulfillments" },
          { key: "notes", label: "Notes" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "lines" && (
        <Card>
          <CardBody>
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-1.5">Product</th>
                  <th className="py-1.5">Qty</th>
                  <th className="py-1.5">Fulfilled</th>
                  {order.lines[0]?.unit_price !== undefined && <th className="py-1.5">Unit Price</th>}
                  {order.lines[0]?.line_total !== undefined && <th className="py-1.5">Total</th>}
                  {order.is_editable && <th className="py-1.5" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="py-1.5">
                      {l.product_name ?? "-"}
                      {l.sku_snapshot && <span className="ml-1.5 text-xs text-slate-400">{l.sku_snapshot}</span>}
                    </td>
                    <td className="py-1.5">{l.quantity}</td>
                    <td className="py-1.5">{l.fulfilled_quantity} / {l.quantity}</td>
                    {l.unit_price !== undefined && <td className="py-1.5">{formatMoney(l.unit_price, order.currency)}</td>}
                    {l.line_total !== undefined && <td className="py-1.5">{formatMoney(l.line_total, order.currency)}</td>}
                    {order.is_editable && (
                      <td className="py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => removeLine.mutate(l.id)}
                          className="text-slate-400 hover:text-danger-600"
                          aria-label="Remove line"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            {order.is_editable && (
              <Can code={PERMISSIONS.order.update}>
                <AddLineRow orderId={order.id} onAdded={invalidate} />
              </Can>
            )}
          </CardBody>
        </Card>
      )}

      {tab === "fulfillments" && (
        <Card>
          <CardHeader title="Fulfillments" description="Stock is deducted the moment a fulfillment is posted." />
          <CardBody>
            {!fulfillments || fulfillments.results.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No fulfillments yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-400">
                  <tr>
                    <th className="py-1.5">Fulfillment #</th>
                    <th className="py-1.5">Warehouse</th>
                    <th className="py-1.5">Status</th>
                    <th className="py-1.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fulfillments.results.map((f) => (
                    <tr key={f.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/app/sales/fulfillments/${f.id}`)}>
                      <td className="py-1.5 font-medium text-slate-900">{f.fulfillment_number}</td>
                      <td className="py-1.5">{f.warehouse_name}</td>
                      <td className="py-1.5">
                        <Badge status={statusVariant(f.status)}>{f.status}</Badge>
                      </td>
                      <td className="py-1.5">{formatDateTime(f.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardBody>
        </Card>
      )}

      {tab === "notes" && (
        <Card>
          <CardHeader title="Notes" />
          <CardBody className="flex flex-col gap-3 text-sm text-slate-700">
            <div>
              <p className="text-xs uppercase text-slate-400">Customer-visible</p>
              <p>{order.notes || "-"}</p>
            </div>
            {order.internal_notes !== undefined && (
              <div>
                <p className="text-xs uppercase text-slate-400">Internal</p>
                <p>{order.internal_notes || "-"}</p>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Totals" />
        <CardBody className="ml-auto flex w-full max-w-xs flex-col gap-1.5 sm:w-72">
          {order.subtotal !== undefined && <Row label="Subtotal" value={formatMoney(order.subtotal, order.currency)} />}
          {order.discount_amount && <Row label="Discount" value={`-${formatMoney(order.discount_amount, order.currency)}`} />}
          {order.tax_amount && <Row label="Tax" value={formatMoney(order.tax_amount, order.currency)} />}
          {order.shipping_amount && <Row label="Shipping" value={formatMoney(order.shipping_amount, order.currency)} />}
          <Row label="Total" value={formatMoney(order.total_amount, order.currency)} bold />
        </CardBody>
      </Card>

      <ConfirmDialog
        open={!!confirmingAction}
        title={confirmingAction ? actionCopy[confirmingAction].title : ""}
        description={confirmingAction ? actionCopy[confirmingAction].description : ""}
        confirmLabel={confirmingAction ? actionCopy[confirmingAction].confirmLabel : ""}
        destructive={confirmingAction ? actionCopy[confirmingAction].destructive : false}
        loading={transition.isPending}
        onCancel={() => setConfirmingAction(null)}
        onConfirm={() => confirmingAction && transition.mutate(actionMap[confirmingAction])}
      />

      {fulfillModalOpen && (
        <CreateFulfillmentModal
          orderId={order.id}
          lines={order.lines}
          onClose={() => setFulfillModalOpen(false)}
          onCreated={() => {
            setFulfillModalOpen(false);
            invalidate();
            setTab("fulfillments");
          }}
        />
      )}
    </div>
  );
}

function AddLineRow({ orderId, onAdded }: { orderId: string; onAdded: () => void }) {
  const { push } = useToast();
  const [product, setProduct] = useState<{ id: string; name: string } | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("");

  const mutation = useMutation({
    mutationFn: () => salesApi.addLine(orderId, { product_id: product!.id, quantity, unit_price: unitPrice || undefined }),
    onSuccess: () => {
      onAdded();
      setProduct(null);
      setQuantity("1");
      setUnitPrice("");
      push({ variant: "success", title: "Line added" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add line", description: friendlyErrorMessage(err) }),
  });

  return (
    <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-dashed border-slate-300 p-3 sm:grid-cols-[1fr_100px_120px_auto]">
      <ProductPicker value={product} onChange={setProduct} />
      <Input label="Quantity" type="number" min="0" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
      <Input label="Unit Price" type="number" step="0.01" placeholder="List price" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
      <div className="flex items-end">
        <Button type="button" variant="outline" disabled={!product} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          Add Line
        </Button>
      </div>
    </div>
  );
}

function CreateFulfillmentModal({
  orderId,
  lines,
  onClose,
  onCreated,
}: {
  orderId: string;
  lines: { id: number; product_name?: string; remaining_quantity: string }[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const { push } = useToast();
  const { data: warehouses } = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list({ page_size: 100 }) });
  const [warehouseId, setWarehouseId] = useState("");
  const [quantities, setQuantities] = useState<Record<number, string>>({});

  const fulfillable = lines.filter((l) => Number(l.remaining_quantity) > 0);

  const mutation = useMutation({
    mutationFn: () =>
      fulfillmentsApi.create({
        sales_order_id: orderId,
        warehouse_id: warehouseId || undefined,
        lines: fulfillable
          .filter((l) => Number(quantities[l.id]) > 0)
          .map((l) => ({ sales_order_line_id: l.id, quantity: quantities[l.id] })),
      }),
    onSuccess: async (fulfillment) => {
      // Posting immediately -- a draft fulfillment with no stock movement
      // yet isn't useful to leave sitting around from this single-step
      // dialog; a partial fulfillment can still be created via the API
      // directly for a pick/pack workflow that needs the two steps.
      await fulfillmentsApi.post(fulfillment.id);
      onCreated();
      push({ variant: "success", title: "Fulfillment posted", description: fulfillment.fulfillment_number });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create fulfillment", description: friendlyErrorMessage(err) }),
  });

  const warehouseOptions = (warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }));
  const anyQuantity = fulfillable.some((l) => Number(quantities[l.id]) > 0);

  return (
    <Modal
      open
      onClose={onClose}
      title="Fulfill Order"
      description="Enter the quantity being fulfilled now for each line."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button loading={mutation.isPending} disabled={!anyQuantity} onClick={() => mutation.mutate()}>
            Fulfill &amp; Post
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Select label="Warehouse" placeholder="Order's own warehouse" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} options={warehouseOptions} />
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-400">
            <tr>
              <th className="py-1.5">Product</th>
              <th className="py-1.5">Remaining</th>
              <th className="py-1.5">Fulfill Now</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {fulfillable.map((l) => (
              <tr key={l.id}>
                <td className="py-1.5">{l.product_name ?? "-"}</td>
                <td className="py-1.5">{l.remaining_quantity}</td>
                <td className="py-1.5">
                  <input
                    type="number"
                    min="0"
                    max={l.remaining_quantity}
                    step="0.01"
                    className="h-9 w-24 rounded-lg border border-slate-300 px-2 text-sm"
                    value={quantities[l.id] ?? ""}
                    onChange={(e) => setQuantities((prev) => ({ ...prev, [l.id]: e.target.value }))}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-sm text-slate-800">{value}</p>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex items-center justify-between text-sm ${bold ? "border-t border-slate-100 pt-1.5 font-semibold text-slate-900" : "text-slate-600"}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
