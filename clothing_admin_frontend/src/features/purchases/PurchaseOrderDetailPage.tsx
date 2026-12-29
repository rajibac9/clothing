import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { goodsReceiptsApi, purchasingApi } from "@/api/services/purchasing";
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
import { ProductPicker, type PickedProduct } from "@/components/patterns/ProductPicker";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

/** Mirrors apps.purchasing.services.purchase_orders.VALID_PO_TRANSITIONS
 * exactly: draft->submitted|cancelled, submitted->approved|cancelled,
 * approved->sent|cancelled, sent->cancelled, received->closed. Receiving
 * (sent/partially_received -> goods receipt) is a separate action, not a
 * header transition -- UX guidance only, backend re-validates. */
function availableActions(status: string) {
  return {
    canSubmit: status === "draft",
    canApprove: status === "submitted",
    canSend: status === "approved",
    canCancel: ["draft", "submitted", "approved", "sent"].includes(status),
    canClose: status === "received",
    canReceive: ["sent", "partially_received"].includes(status),
  };
}

export function PurchaseOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [tab, setTab] = useState("lines");
  const [confirmingAction, setConfirmingAction] = useState<"submit" | "approve" | "send" | "cancel" | "close" | null>(null);
  const [receiveModalOpen, setReceiveModalOpen] = useState(false);

  const { data: order, isLoading } = useQuery({ queryKey: ["purchase-orders", id], queryFn: () => purchasingApi.get(id!) });
  const { data: receipts } = useQuery({
    queryKey: ["goods-receipts", id],
    queryFn: () => goodsReceiptsApi.list({ purchase_order: id }),
    enabled: tab === "receipts",
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["purchase-orders", id] });
    void queryClient.invalidateQueries({ queryKey: ["purchase-orders"] });
    void queryClient.invalidateQueries({ queryKey: ["goods-receipts", id] });
  };

  const transition = useMutation({
    mutationFn: (fn: (id: string) => Promise<unknown>) => fn(id!),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Purchase order updated" });
      setConfirmingAction(null);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update order", description: friendlyErrorMessage(err) }),
  });

  const removeLine = useMutation({
    mutationFn: (lineId: number) => purchasingApi.removeLine(id!, lineId),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Line removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove line", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !order) return <FullPageSpinner />;
  const actions = availableActions(order.status);
  const actionMap = { submit: purchasingApi.submit, approve: purchasingApi.approve, send: purchasingApi.send, cancel: purchasingApi.cancel, close: purchasingApi.close };
  const actionCopy: Record<string, { title: string; description: string; destructive: boolean; confirmLabel: string }> = {
    submit: { title: "Submit for approval?", description: "This locks the order for editing until reviewed.", destructive: false, confirmLabel: "Submit" },
    approve: { title: "Approve this purchase order?", description: "Approving allows it to be sent to the supplier.", destructive: false, confirmLabel: "Approve" },
    send: { title: "Mark as sent to supplier?", description: "This confirms the order has been placed with the supplier.", destructive: false, confirmLabel: "Mark Sent" },
    cancel: { title: "Cancel this purchase order?", description: "This cannot be undone once any quantity has been received.", destructive: true, confirmLabel: "Cancel Order" },
    close: { title: "Close this purchase order?", description: "Closing marks this order as fully complete.", destructive: false, confirmLabel: "Close Order" },
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={order.po_number}
        breadcrumbs={[{ label: "Purchases", to: "/app/purchases" }, { label: order.po_number }]}
        action={
          <div className="flex items-center gap-2">
            <Badge status={statusVariant(order.status)}>{order.status.replace(/_/g, " ")}</Badge>
            {actions.canReceive && (
              <Can code={PERMISSIONS.goodsReceipt.create}>
                <Button variant="outline" onClick={() => setReceiveModalOpen(true)}>Receive Goods</Button>
              </Can>
            )}
            {actions.canSubmit && <Can code={PERMISSIONS.purchaseOrder.submit}><Button onClick={() => setConfirmingAction("submit")}>Submit</Button></Can>}
            {actions.canApprove && <Can code={PERMISSIONS.purchaseOrder.approve}><Button onClick={() => setConfirmingAction("approve")}>Approve</Button></Can>}
            {actions.canSend && <Can code={PERMISSIONS.purchaseOrder.send}><Button onClick={() => setConfirmingAction("send")}>Mark Sent</Button></Can>}
            {actions.canClose && <Can code={PERMISSIONS.purchaseOrder.close}><Button onClick={() => setConfirmingAction("close")}>Close</Button></Can>}
            {actions.canCancel && (
              <Can code={PERMISSIONS.purchaseOrder.cancel}>
                <Button variant="danger" onClick={() => setConfirmingAction("cancel")}>Cancel</Button>
              </Can>
            )}
          </div>
        }
      />

      <Card>
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Supplier" value={order.supplier_name} />
          <Field label="Warehouse" value={order.warehouse_name} />
          <Field label="Order Date" value={formatDateTime(order.order_date)} />
          <Field label="Expected Delivery" value={order.expected_delivery_date ? formatDateTime(order.expected_delivery_date) : "-"} />
          <Field label="Supplier Reference" value={order.supplier_reference || "-"} />
          <Field label="Created By" value={order.created_by_email ?? "-"} />
        </CardBody>
      </Card>

      <Tabs items={[{ key: "lines", label: "Lines", count: order.lines.length }, { key: "receipts", label: "Goods Receipts" }, { key: "notes", label: "Notes" }]} active={tab} onChange={setTab} />

      {tab === "lines" && (
        <Card>
          <CardBody>
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-1.5">Product</th>
                  <th className="py-1.5">Qty</th>
                  <th className="py-1.5">Received</th>
                  {order.lines[0]?.unit_cost !== undefined && <th className="py-1.5">Unit Cost</th>}
                  {order.lines[0]?.line_total !== undefined && <th className="py-1.5">Total</th>}
                  {order.is_editable && <th className="py-1.5" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="py-1.5">{l.product_name}{l.supplier_sku && <span className="ml-1.5 text-xs text-slate-400">{l.supplier_sku}</span>}</td>
                    <td className="py-1.5">{l.quantity}</td>
                    <td className="py-1.5">{l.received_quantity} / {l.quantity}</td>
                    {l.unit_cost !== undefined && <td className="py-1.5">{formatMoney(l.unit_cost, order.currency)}</td>}
                    {l.line_total !== undefined && <td className="py-1.5">{formatMoney(l.line_total, order.currency)}</td>}
                    {order.is_editable && (
                      <td className="py-1.5 text-right">
                        <button type="button" onClick={() => removeLine.mutate(l.id)} className="text-slate-400 hover:text-danger-600" aria-label="Remove line">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {order.is_editable && (
              <Can code={PERMISSIONS.purchaseOrder.update}>
                <AddLineRow orderId={order.id} onAdded={invalidate} />
              </Can>
            )}
          </CardBody>
        </Card>
      )}

      {tab === "receipts" && (
        <Card>
          <CardHeader title="Goods Receipts" description="Stock is added the moment a receipt is posted." />
          <CardBody>
            {!receipts || receipts.results.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No goods receipts yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-400">
                  <tr>
                    <th className="py-1.5">Receipt #</th>
                    <th className="py-1.5">Warehouse</th>
                    <th className="py-1.5">Status</th>
                    <th className="py-1.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receipts.results.map((r) => (
                    <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/app/purchases/receipts/${r.id}`)}>
                      <td className="py-1.5 font-medium text-slate-900">{r.receipt_number}</td>
                      <td className="py-1.5">{r.warehouse_name}</td>
                      <td className="py-1.5"><Badge status={statusVariant(r.status)}>{r.status}</Badge></td>
                      <td className="py-1.5">{formatDateTime(r.created_at)}</td>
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
              <p className="text-xs uppercase text-slate-400">Notes</p>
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

      {receiveModalOpen && (
        <ReceiveGoodsModal
          orderId={order.id}
          lines={order.lines}
          onClose={() => setReceiveModalOpen(false)}
          onCreated={() => {
            setReceiveModalOpen(false);
            invalidate();
            setTab("receipts");
          }}
        />
      )}
    </div>
  );
}

function AddLineRow({ orderId, onAdded }: { orderId: string; onAdded: () => void }) {
  const { push } = useToast();
  const [product, setProduct] = useState<PickedProduct | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [unitCost, setUnitCost] = useState("");

  const mutation = useMutation({
    mutationFn: () =>
      purchasingApi.addLine(orderId, {
        product_id: product!.id,
        variant_id: product!.variant_id ?? undefined,
        quantity,
        unit_cost: unitCost || undefined,
      }),
    onSuccess: () => {
      onAdded();
      setProduct(null);
      setQuantity("1");
      setUnitCost("");
      push({ variant: "success", title: "Line added" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add line", description: friendlyErrorMessage(err) }),
  });

  return (
    <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-dashed border-slate-300 p-3 sm:grid-cols-[1fr_100px_120px_auto]">
      <ProductPicker value={product} onChange={setProduct} />
      <Input label="Quantity" type="number" min="0" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
      <Input label="Unit Cost" type="number" step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
      <div className="flex items-end">
        <Button type="button" variant="outline" disabled={!product} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          Add Line
        </Button>
      </div>
    </div>
  );
}

function ReceiveGoodsModal({
  orderId,
  lines,
  onClose,
  onCreated,
}: {
  orderId: string;
  lines: { id: number; product_name: string; remaining_quantity: string }[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const { push } = useToast();
  const { data: warehouses } = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list({ page_size: 100 }) });
  const [warehouseId, setWarehouseId] = useState("");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [quantities, setQuantities] = useState<Record<number, string>>({});

  const receivable = lines.filter((l) => Number(l.remaining_quantity) > 0);

  const mutation = useMutation({
    mutationFn: () =>
      goodsReceiptsApi.create({
        purchase_order_id: orderId,
        warehouse_id: warehouseId || undefined,
        supplier_delivery_note: deliveryNote,
        lines: receivable.filter((l) => Number(quantities[l.id]) > 0).map((l) => ({ purchase_order_line_id: l.id, quantity: quantities[l.id] })),
      }),
    onSuccess: async (receipt) => {
      await goodsReceiptsApi.post(receipt.id);
      onCreated();
      push({ variant: "success", title: "Goods receipt posted", description: receipt.receipt_number });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create receipt", description: friendlyErrorMessage(err) }),
  });

  const warehouseOptions = (warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }));
  const anyQuantity = receivable.some((l) => Number(quantities[l.id]) > 0);

  return (
    <Modal
      open
      onClose={onClose}
      title="Receive Goods"
      description="Enter the quantity received now for each line."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
          <Button loading={mutation.isPending} disabled={!anyQuantity} onClick={() => mutation.mutate()}>Receive &amp; Post</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Select label="Warehouse" placeholder="Order's own warehouse" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} options={warehouseOptions} />
        <Input label="Supplier Delivery Note" value={deliveryNote} onChange={(e) => setDeliveryNote(e.target.value)} />
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-400">
            <tr>
              <th className="py-1.5">Product</th>
              <th className="py-1.5">Remaining</th>
              <th className="py-1.5">Receive Now</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {receivable.map((l) => (
              <tr key={l.id}>
                <td className="py-1.5">{l.product_name}</td>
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
