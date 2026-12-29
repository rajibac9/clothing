import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { goodsReceiptsApi, purchasingApi } from "@/api/services/purchasing";
import { warehousesApi } from "@/api/services/org";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Figure, Figures } from "@/components/ui/Figures";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { SumRow } from "@/components/ui/SumRow";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { PieceName } from "@/components/patterns/PieceName";
import { ProductPicker, type PickedProduct } from "@/components/patterns/ProductPicker";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import type { PurchaseOrderLine } from "@/types/purchasing";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatDateTime, formatMoney, formatNumber } from "@/utils/format";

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
  const { can } = useCan();
  const [tab, setTab] = useUrlState("tab", "lines", "list");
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
      push({ variant: "success", title: "Piece removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove it", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !order) return <FullPageSpinner />;
  const actions = availableActions(order.status);
  const ordered = order.lines.reduce((sum, l) => sum + Number(l.quantity), 0);
  const arrived = order.lines.reduce((sum, l) => sum + Number(l.received_quantity), 0);
  const actionMap = { submit: purchasingApi.submit, approve: purchasingApi.approve, send: purchasingApi.send, cancel: purchasingApi.cancel, close: purchasingApi.close };
  const actionCopy: Record<string, { title: string; description: string; destructive: boolean; confirmLabel: string }> = {
    submit: { title: "Send for approval?", description: "It can no longer be changed. Somebody who may approve looks at it.", destructive: false, confirmLabel: "Send for approval" },
    approve: { title: "Approve this purchase order?", description: "Then it can go to the supplier.", destructive: false, confirmLabel: "Approve" },
    send: { title: "Is it sent to the supplier?", description: "Mark it once you have ordered the pieces from them. The app sends nothing itself.", destructive: false, confirmLabel: "Yes, it is sent" },
    cancel: { title: "Cancel this purchase order?", description: "This cannot be undone.", destructive: true, confirmLabel: "Cancel the order" },
    close: { title: "Close this purchase order?", description: "Everything about it is finished.", destructive: false, confirmLabel: "Close the order" },
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={order.po_number}
        breadcrumbs={[{ label: "Purchases", to: "/app/purchases" }, { label: order.po_number }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={order.status} />
            {actions.canSubmit && <Can code={PERMISSIONS.purchaseOrder.submit}><Button onClick={() => setConfirmingAction("submit")}>Send for approval</Button></Can>}
            {actions.canApprove && <Can code={PERMISSIONS.purchaseOrder.approve}><Button onClick={() => setConfirmingAction("approve")}>Approve</Button></Can>}
            {actions.canSend && <Can code={PERMISSIONS.purchaseOrder.send}><Button onClick={() => setConfirmingAction("send")}>Mark as sent</Button></Can>}
            {actions.canReceive && <Can code={PERMISSIONS.goodsReceipt.create}><Button onClick={() => setReceiveModalOpen(true)}>Count in what arrived</Button></Can>}
            {actions.canClose && <Can code={PERMISSIONS.purchaseOrder.close}><Button onClick={() => setConfirmingAction("close")}>Close</Button></Can>}
            <MoreMenu actions={[actions.canCancel && can(PERMISSIONS.purchaseOrder.cancel) && { label: "Cancel purchase order", danger: true, onClick: () => setConfirmingAction("cancel") }]} />
          </div>
        }
      />

      <Figures className="lg:grid-cols-4">
        <Figure label="From" value={order.supplier_name} note={order.supplier_reference && `Their number: ${order.supplier_reference}`} />
        <Figure label="Total" value={formatMoney(order.total_amount, order.currency)} />
        <Figure label="Arrived" value={`${formatNumber(arrived)} of ${formatNumber(ordered)}`} note={arrived >= ordered && ordered > 0 ? "Everything is here" : `To ${order.warehouse_name}`} tone={arrived >= ordered && ordered > 0 ? "good" : undefined} />
        <Figure label="Expected" value={order.expected_delivery_date ? formatDate(order.expected_delivery_date, "MMM d") : "Not set"} note={`Ordered ${formatDate(order.order_date)}`} />
      </Figures>

      <Tabs items={[{ key: "lines", label: "Pieces", count: order.lines.length }, { key: "receipts", label: "Deliveries" }, { key: "notes", label: "Notes" }]} active={tab} onChange={setTab} />

      {tab === "lines" && (
        <Card>
          <CardBody tabIndex={0}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
                <tr>
                  <th className="py-2.5">Product</th>
                  <th className="py-2.5 text-right">Ordered</th>
                  <th className="py-2.5 text-right">Arrived</th>
                  {order.lines[0]?.unit_cost !== undefined && <th className="py-2.5 text-right">Cost of one</th>}
                  {order.lines[0]?.line_total !== undefined && <th className="py-2.5 text-right">Total</th>}
                  {order.is_editable && <th className="py-2.5"><span className="sr-only">Remove</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5"><PieceName name={l.product_name} options={l.options} sku={l.supplier_sku} image={l.image_url} /></td>
                    <td className="py-2.5 text-right">{formatNumber(l.quantity)}</td>
                    <td className={`py-2.5 text-right ${l.is_fully_received ? "text-success-700" : ""}`}>{formatNumber(l.received_quantity)}</td>
                    {l.unit_cost !== undefined && <td className="py-2.5 text-right">{formatMoney(l.unit_cost, order.currency)}</td>}
                    {l.line_total !== undefined && <td className="py-2.5 text-right font-medium text-slate-900">{formatMoney(l.line_total, order.currency)}</td>}
                    {order.is_editable && (
                      <td className="py-2.5 text-right">
                        <RemoveButton what={[l.product_name, l.options].filter(Boolean).join(", ")} onRemove={() => removeLine.mutate(l.id)} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="ml-auto flex w-full flex-col gap-1.5 border-t border-slate-200 pt-4 sm:w-72">
              {order.subtotal !== undefined && <SumRow label="Pieces" value={formatMoney(order.subtotal, order.currency)} />}
              {Number(order.discount_amount) > 0 && <SumRow label="Discount" value={`− ${formatMoney(order.discount_amount!, order.currency)}`} tone="good" />}
              {Number(order.tax_amount) > 0 && <SumRow label="Tax" value={formatMoney(order.tax_amount!, order.currency)} />}
              {Number(order.shipping_amount) > 0 && <SumRow label="Delivery" value={formatMoney(order.shipping_amount!, order.currency)} />}
              <SumRow label="Total" value={formatMoney(order.total_amount, order.currency)} total />
            </div>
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
          <CardHeader title="Deliveries" description="Each time pieces came in and were added to the stock." />
          <CardBody>
            {!receipts || receipts.results.length === 0 ? (
              <NoneYet>Nothing has arrived yet.</NoneYet>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
                  <tr>
                    <th className="py-2.5">Number</th>
                    <th className="py-2.5">Warehouse</th>
                    <th className="py-2.5">Status</th>
                    <th className="py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receipts.results.map((r) => (
                    <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/app/purchases/receipts/${r.id}`)}>
                      <td className="py-2.5 font-medium text-slate-900">{r.receipt_number}</td>
                      <td className="py-2.5">{r.warehouse_name}</td>
                      <td className="py-2.5"><StatusBadge value={r.status} /></td>
                      <td className="py-2.5">{formatDateTime(r.created_at)}</td>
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
              <p className="text-[13px] text-slate-500">For the supplier</p>
              <p>{order.notes || "Nothing written."}</p>
            </div>
            {order.internal_notes !== undefined && (
              <div>
                <p className="text-[13px] text-slate-500">Only for the shop</p>
                <p>{order.internal_notes || "Nothing written."}</p>
              </div>
            )}
          </CardBody>
        </Card>
      )}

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
      push({ variant: "success", title: "Piece added" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add it", description: friendlyErrorMessage(err) }),
  });

  return (
    <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-200 pt-5 sm:grid-cols-[1fr_100px_120px_auto]">
      <ProductPicker value={product} onChange={setProduct} />
      <Input label="Quantity" type="number" min="0" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
      <Input label="Cost of one" type="number" step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
      <div className="flex items-end">
        <Button type="button" variant="outline" disabled={!product} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          Add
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
  lines: PurchaseOrderLine[];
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
      push({ variant: "success", title: "Added to the stock", description: receipt.receipt_number });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't count it in", description: friendlyErrorMessage(err) }),
  });

  const warehouseOptions = (warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }));
  const anyQuantity = receivable.some((l) => Number(quantities[l.id]) > 0);

  return (
    <Modal
      open
      onClose={onClose}
      title="Count in what arrived"
      description="They are added to the stock at once."
      size="lg"
      footer={
        <>
          <Button variant="ghost" className="mr-auto" onClick={() => setQuantities(Object.fromEntries(receivable.map((l) => [l.id, String(Number(l.remaining_quantity))])))}>Everything came</Button>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>Cancel</Button>
          <Button loading={mutation.isPending} disabled={!anyQuantity} onClick={() => mutation.mutate()}>Add to the stock</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Select label="Warehouse" placeholder="The one on the order" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} options={warehouseOptions} />
        <Input label="Number on their delivery note" value={deliveryNote} onChange={(e) => setDeliveryNote(e.target.value)} />
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
            <tr>
              <th className="py-2.5">Product</th>
              <th className="py-2.5">Still to come</th>
              <th className="py-2.5">Arrived now</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {receivable.map((l) => (
              <tr key={l.id}>
                <td className="py-2.5"><PieceName name={l.product_name} options={l.options} image={l.image_url} /></td>
                <td className="py-2.5">{formatNumber(l.remaining_quantity)}</td>
                <td className="py-2.5">
                  <input
                    type="number"
                    min="0"
                    max={l.remaining_quantity}
                    step="0.01"
                    aria-label={`How many of ${l.product_name} ${l.options ?? ""} arrived`}
                    className="h-10 w-24 px-2.5"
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
