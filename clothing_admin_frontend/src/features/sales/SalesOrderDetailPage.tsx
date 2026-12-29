import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CheckCircle2,
  CreditCard,
  Ellipsis,
  ExternalLink,
  FileText,
  Package,
  PackageCheck,
  Printer,
  Receipt,
  RotateCcw,
  Trash2,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { documentsApi } from "@/api/services/documents";
import { warehousesApi } from "@/api/services/org";
import { paymentsApi } from "@/api/services/payments";
import { fulfillmentsApi, salesApi } from "@/api/services/sales";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProductPicker, type PickedProduct } from "@/components/patterns/ProductPicker";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { PERMISSIONS } from "@/constants/permissions";
import { ShipmentPanel } from "@/features/shipping/ShipmentPanel";
import { useUrlState } from "@/hooks/useUrlState";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatDateTime, formatMoney } from "@/utils/format";

function availableActions(status: string) {
  return {
    canConfirm: status === "draft",
    canCancel: ["draft", "confirmed", "processing"].includes(status),
    canClose: status === "fulfilled",
    canFulfill: ["confirmed", "partially_fulfilled"].includes(status),
    canBill: status !== "cancelled",
  };
}

const ORDER_STEPS = [
  { key: "draft", label: "Draft" },
  { key: "confirmed", label: "Confirmed" },
  { key: "fulfilled", label: "Fulfilled" },
  { key: "closed", label: "Closed" },
] as const;

function stepIndexForStatus(status: string): number {
  if (status === "draft") return 0;
  if (status === "confirmed" || status === "processing" || status === "partially_fulfilled") return 1;
  if (status === "fulfilled") return 2;
  if (status === "closed") return 3;
  return -1;
}

export function SalesOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const [tab, setTab] = useUrlState("tab", "lines", "list");
  const [confirmingAction, setConfirmingAction] = useState<"confirm" | "cancel" | "close" | null>(null);
  const [fulfillModalOpen, setFulfillModalOpen] = useState(false);

  const { data: order, isLoading } = useQuery({
    queryKey: ["sales-orders", id],
    queryFn: () => salesApi.get(id!),
  });

  const { data: fulfillments } = useQuery({
    queryKey: ["sales-fulfillments", id],
    queryFn: () => fulfillmentsApi.list({ sales_order: id }),
    enabled: Boolean(id),
  });

  const { data: orderDocuments } = useQuery({
    queryKey: ["order-documents", id],
    queryFn: () => documentsApi.list({ entity_id: id, page_size: 20 }),
    enabled: Boolean(id),
  });

  // An order has no payment until somebody records one: then all of it is due.
  const { data: payment, isLoading: paymentLoading } = useQuery({
    queryKey: ["payments", "of-order", id],
    queryFn: async () => (await paymentsApi.list({ sales_order: id, page_size: 1 })).results[0] ?? null,
    enabled: Boolean(id) && can(PERMISSIONS.payment.view),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["payments", "of-order", id] });
    void queryClient.invalidateQueries({ queryKey: ["sales-orders", id] });
    void queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
    void queryClient.invalidateQueries({ queryKey: ["sales-fulfillments", id] });
    void queryClient.invalidateQueries({ queryKey: ["order-documents", id] });
  };

  const transition = useMutation({
    mutationFn: (fn: (orderId: string) => Promise<unknown>) => fn(id!),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Order status updated" });
      setConfirmingAction(null);
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't update order", description: friendlyErrorMessage(err) }),
  });

  const addLineInstant = useMutation({
    mutationFn: (picked: PickedProduct) =>
      salesApi.addLine(id!, {
        product_id: picked.id,
        variant_id: picked.variant_id ?? undefined,
        quantity: "1",
        unit_price: picked.selling_price || undefined,
      }),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Item added to order" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't add item", description: friendlyErrorMessage(err) }),
  });

  const removeLine = useMutation({
    mutationFn: (lineId: number) => salesApi.removeLine(id!, lineId),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Item removed" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't remove item", description: friendlyErrorMessage(err) }),
  });

  const recordPayment = useMutation({
    mutationFn: () => paymentsApi.getOrCreateForOrder(id!),
    onSuccess: (payment) => navigate(`/app/payments/${payment.id}`),
    onError: (err) =>
      push({ variant: "error", title: "Couldn't open payment", description: friendlyErrorMessage(err) }),
  });

  const generateDocMutation = useMutation({
    mutationFn: async (docType: "sales_invoice" | "sales_receipt") => {
      const doc = await documentsApi.generate(docType, id!);
      await documentsApi.openDocument(doc.id);
      return { doc, docType };
    },
    onSuccess: ({ docType }) => {
      void queryClient.invalidateQueries({ queryKey: ["order-documents", id] });
      push({
        variant: "success",
        title: docType === "sales_invoice" ? "Invoice / Bill opened" : "Receipt opened",
        description: "Your PDF opened in a new tab ready to print or download.",
      });
    },
    onError: (err) =>
      push({
        variant: "error",
        title: "Couldn't generate bill",
        description: friendlyErrorMessage(err),
      }),
  });

  if (isLoading || !order) return <FullPageSpinner />;

  const actions = availableActions(order.status);
  const currentStep = stepIndexForStatus(order.status);
  const actionMap = { confirm: salesApi.confirm, cancel: salesApi.cancel, close: salesApi.close };
  const actionCopy = {
    confirm: {
      title: "Confirm this order?",
      description: "Confirming locks pricing and allows stock fulfillment and billing.",
      destructive: false,
      confirmLabel: "Confirm Order",
    },
    cancel: {
      title: "Cancel this order?",
      description: "This cannot be undone once any quantity has been fulfilled.",
      destructive: true,
      confirmLabel: "Cancel Order",
    },
    close: {
      title: "Close this order?",
      description: "Closing marks this order as completely finished.",
      destructive: false,
      confirmLabel: "Close Order",
    },
  };

  const due = payment ? Number(payment.remaining_amount) : Number(order.total_amount ?? 0);
  const unpaid = order.status !== "cancelled" && due > 0;
  const printing = (type: "sales_invoice" | "sales_receipt") => generateDocMutation.isPending && generateDocMutation.variables === type;
  const docs = orderDocuments?.results ?? [];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <PageHeader
        title={`Order ${order.order_number}`}
        description={`${order.customer_name_snapshot || "Walk-in Customer"}, ${formatDate(order.order_date)}`}
        breadcrumbs={[{ label: "Sales Orders", to: "/app/sales" }, { label: order.order_number }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {actions.canBill && (
              <Can code={PERMISSIONS.document.generate}>
                <Button variant="outline" loading={printing("sales_invoice")} onClick={() => generateDocMutation.mutate("sales_invoice")}>
                  <Printer className="h-4 w-4" /> Print bill
                </Button>
              </Can>
            )}
            {actions.canConfirm && (
              <Can code={PERMISSIONS.order.confirm}>
                <Button onClick={() => setConfirmingAction("confirm")}>
                  <CheckCircle2 className="h-4 w-4" /> Confirm Order
                </Button>
              </Can>
            )}
            {actions.canFulfill && (
              <Can code={PERMISSIONS.fulfillment.create}>
                <Button onClick={() => setFulfillModalOpen(true)}>
                  <PackageCheck className="h-4 w-4" /> Fulfill Stock
                </Button>
              </Can>
            )}
            {actions.canClose && (
              <Can code={PERMISSIONS.order.close}>
                <Button variant={unpaid ? "outline" : "primary"} onClick={() => setConfirmingAction("close")}>
                  <Check className="h-4 w-4" /> Close Order
                </Button>
              </Can>
            )}
            <MoreActions
              items={[
                actions.canBill && can(PERMISSIONS.document.generate) && { label: "Print a receipt", icon: Receipt, run: () => generateDocMutation.mutate("sales_receipt") },
                order.status !== "draft" && order.status !== "cancelled" && can(PERMISSIONS.returnRecord.create) && { label: "Return or exchange", icon: RotateCcw, run: () => navigate(`/app/sales/returns/new?sales_order_id=${order.id}`) },
                actions.canCancel && can(PERMISSIONS.order.cancel) && { label: "Cancel the order", icon: XCircle, run: () => setConfirmingAction("cancel"), danger: true },
              ]}
            />
          </div>
        }
      />

      {/* Order Lifecycle Stepper */}
      {order.status === "cancelled" ? (
        <div className="flex items-center justify-between rounded-xl border border-danger-200 bg-danger-50/70 px-4 py-3 text-sm text-danger-800">
          <div className="flex items-center gap-2 font-medium">
            <XCircle className="h-4 w-4 text-danger-600" />
            This order was cancelled{order.cancelled_at ? ` on ${formatDateTime(order.cancelled_at)}` : ""}.
          </div>
          <Badge status="danger">Cancelled</Badge>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface px-4 py-3 sm:px-5">
          <div className="flex items-center justify-between gap-2">
            {ORDER_STEPS.map((step, idx) => {
              const isDone = idx < currentStep || order.status === "closed";
              const isCurrent = idx === currentStep && order.status !== "closed";
              return (
                <div key={step.key} className="flex flex-1 items-center gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                        isDone
                          ? "bg-success-600 text-on-fill"
                          : isCurrent
                            ? "bg-brand-600 text-on-fill "
                            : "bg-slate-100 text-slate-400"
                      }`}
                    >
                      {isDone ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        isDone || isCurrent ? "text-slate-900" : "text-slate-400"
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                  {idx < ORDER_STEPS.length - 1 && (
                    <div className={`h-0.5 flex-1 rounded ${idx < currentStep ? "bg-success-500" : "bg-slate-200"}`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN (8 cols): Tabs & Tables */}
        <div className="flex flex-col gap-4 lg:col-span-8">
          <Tabs
            items={[
              { key: "lines", label: "Order Items", count: order.lines.length },
              { key: "fulfillments", label: "Fulfillments", count: fulfillments?.results.length ?? 0 },
              { key: "delivery", label: "Delivery" },
              { key: "documents", label: "Bills & Receipts", count: docs.length },
              { key: "notes", label: "Notes" },
            ]}
            active={tab}
            onChange={setTab}
          />

          {tab === "lines" && (
            <Card className="overflow-hidden">
                {order.is_editable && (
                  <Can code={PERMISSIONS.order.update}>
                    <div className="border-b border-slate-200 px-4 py-3">
                      <ProductPicker
                        label="Add another item to this draft order (adds immediately)"
                        value={null}
                        onChange={(picked) => picked && addLineInstant.mutate(picked)}
                      />
                    </div>
                  </Can>
                )}

                {order.lines.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <Package className="h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-medium text-slate-700">No items in this order</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Items">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                        <tr>
                          <th className="px-3.5 py-2.5">Style / Variant</th>
                          <th className="px-3 py-2.5 text-center">Qty</th>
                          <th className="px-3 py-2.5 text-center">Fulfilled</th>
                          {order.lines[0]?.unit_price !== undefined && <th className="px-3 py-2.5 text-right">Unit Price</th>}
                          {order.lines[0]?.line_total !== undefined && <th className="px-3.5 py-2.5 text-right">Line Total</th>}
                          {order.is_editable && <th className="w-10 px-2 py-2.5" />}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-surface">
                        {order.lines.map((l) => (
                          <tr key={l.id} className="hover:bg-slate-50/60">
                            <td className="px-3.5 py-2.5">
                              <p className="font-medium text-slate-900">{l.product_name ?? "—"}</p>
                              {l.sku_snapshot && (
                                <p className="font-mono text-[11px] text-slate-400">{l.sku_snapshot}</p>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-center font-medium text-slate-900">
                              {Number(l.quantity)}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <Badge status={l.is_fully_fulfilled ? "success" : "neutral"}>
                                {Number(l.fulfilled_quantity)} / {Number(l.quantity)}
                              </Badge>
                            </td>
                            {l.unit_price !== undefined && (
                              <td className="px-3 py-2.5 text-right text-slate-700">
                                {formatMoney(l.unit_price, order.currency)}
                              </td>
                            )}
                            {l.line_total !== undefined && (
                              <td className="px-3.5 py-2.5 text-right font-semibold text-slate-900">
                                {formatMoney(l.line_total, order.currency)}
                              </td>
                            )}
                            {order.is_editable && (
                              <td className="px-2 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => removeLine.mutate(l.id)}
                                  className="rounded p-1 text-slate-400 hover:bg-danger-50 hover:text-danger-600"
                                  aria-label="Remove item"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
            </Card>
          )}

          {tab === "fulfillments" && (
            <Card>
              <CardHeader
                title="Stock Fulfillments"
                description="Stock is deducted from the warehouse when a fulfillment is posted."
                action={
                  actions.canFulfill && (
                    <Can code={PERMISSIONS.fulfillment.create}>
                      <Button size="sm" onClick={() => setFulfillModalOpen(true)}>
                        <PackageCheck className="h-3.5 w-3.5" /> Fulfill Stock
                      </Button>
                    </Can>
                  )
                }
              />
              <CardBody>
                {!fulfillments || fulfillments.results.length === 0 ? (
                  <NoneYet>
                    No fulfillments yet.{actions.canFulfill ? " Click Fulfill Stock to dispatch items." : ""}
                  </NoneYet>
                ) : (
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 text-xs text-slate-400">
                      <tr>
                        <th className="py-2">Fulfillment #</th>
                        <th className="py-2">Warehouse</th>
                        <th className="py-2">Status</th>
                        <th className="py-2">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {fulfillments.results.map((f) => (
                        <tr
                          key={f.id}
                          className="cursor-pointer hover:bg-slate-50"
                          onClick={() => navigate(`/app/sales/fulfillments/${f.id}`)}
                        >
                          <td className="py-2 font-medium text-brand-700">{f.fulfillment_number}</td>
                          <td className="py-2">{f.warehouse_name}</td>
                          <td className="py-2">
                            <StatusBadge value={f.status} />
                          </td>
                          <td className="py-2 text-slate-500">{formatDateTime(f.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardBody>
            </Card>
          )}

          {tab === "delivery" && (
            <Card>
              <CardHeader title="Delivery" description="Send it with a courier and follow the parcel." />
              <CardBody>
                <ShipmentPanel salesOrderId={order.id} onChange={invalidate} />
              </CardBody>
            </Card>
          )}

          {tab === "documents" && (
            <Card>
              <CardHeader
                title="Bills, Invoices & Receipts"
                description="Generate and print official PDF invoices or receipts for this order."
                action={
                  actions.canBill && (
                    <Can code={PERMISSIONS.document.generate}>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          loading={generateDocMutation.isPending && generateDocMutation.variables === "sales_invoice"}
                          onClick={() => generateDocMutation.mutate("sales_invoice")}
                        >
                          <Printer className="h-3.5 w-3.5" /> Generate Invoice PDF
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={generateDocMutation.isPending && generateDocMutation.variables === "sales_receipt"}
                          onClick={() => generateDocMutation.mutate("sales_receipt")}
                        >
                          <Receipt className="h-3.5 w-3.5" /> Receipt PDF
                        </Button>
                      </div>
                    </Can>
                  )
                }
              />
              <CardBody>
                {docs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
                    <FileText className="h-8 w-8 text-slate-300" />
                    <p className="text-sm font-medium text-slate-700">No bills generated for this order yet</p>
                    <p className="text-xs text-slate-500">
                      Print bill, above, makes one and opens it.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {docs.map((doc) => (
                      <div key={doc.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-slate-900">
                              {doc.title || doc.document_type.replace(/_/g, " ")}
                            </p>
                            <p className="text-xs text-slate-400">
                              {doc.reference_number || doc.document_type.replace(/_/g, " ")} • {formatDateTime(doc.created_at)}
                            </p>
                          </div>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => void documentsApi.openDocument(doc.id)}>
                          <ExternalLink className="h-3.5 w-3.5" /> Open / Print PDF
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          {tab === "notes" && (
            <Card>
              <CardHeader title="Order Notes" />
              <CardBody className="flex flex-col gap-3 text-sm text-slate-700">
                <div>
                  <p className="text-xs font-medium text-slate-400">Customer-visible Notes</p>
                  <p className="mt-1">{order.notes || "No notes recorded."}</p>
                </div>
                {order.internal_notes !== undefined && (
                  <div>
                    <p className="text-xs font-medium text-slate-400">Internal Notes</p>
                    <p className="mt-1">{order.internal_notes || "—"}</p>
                  </div>
                )}
              </CardBody>
            </Card>
          )}
        </div>

        {/* RIGHT COLUMN (4 cols): Financial Summary + Customer Details */}
        <div className="flex flex-col gap-5 lg:col-span-4">
          <Card>
            <CardHeader
              title="Payment"
              action={
                can(PERMISSIONS.payment.view) &&
                !paymentLoading &&
                order.status !== "cancelled" && (
                  <Badge status={!unpaid ? "success" : payment && Number(payment.amount_paid) > 0 ? "info" : "warning"}>
                    {!unpaid ? "Paid" : payment && Number(payment.amount_paid) > 0 ? "Partly paid" : "Not paid"}
                  </Badge>
                )
              }
            />
            <CardBody className="flex flex-col gap-2">
              {order.subtotal !== undefined && <Row label="Subtotal" value={formatMoney(order.subtotal, order.currency)} />}
              {Number(order.discount_amount || 0) > 0 && (
                <Row label="Discount" value={`− ${formatMoney(order.discount_amount!, order.currency)}`} accent="text-success-700" />
              )}
              {Number(order.tax_amount || 0) > 0 && (
                <Row label="Tax" value={formatMoney(order.tax_amount!, order.currency)} />
              )}
              {Number(order.shipping_amount || 0) > 0 && (
                <Row label="Delivery" value={formatMoney(order.shipping_amount!, order.currency)} />
              )}
              <Row label="Total" value={formatMoney(order.total_amount, order.currency)} bold />
              {payment && Number(payment.amount_paid) > 0 && <Row label="Paid" value={formatMoney(payment.amount_paid, order.currency)} />}
              {payment && Number(payment.amount_refunded) > 0 && <Row label="Sent back" value={formatMoney(payment.amount_refunded, order.currency)} />}
              {payment && unpaid && <Row label="Still to pay" value={formatMoney(due, order.currency)} bold />}

              <div className="mt-2 empty:hidden">
                {unpaid ? (
                  <Can code={PERMISSIONS.payment.create}>
                    <Button className="w-full" variant={order.status === "fulfilled" ? "primary" : "outline"} loading={recordPayment.isPending} onClick={() => recordPayment.mutate()}>
                      <CreditCard className="h-4 w-4" /> Record Payment
                    </Button>
                  </Can>
                ) : (
                  payment && (
                    <Button className="w-full" variant="outline" onClick={() => navigate(`/app/payments/${payment.id}`)}>
                      <CreditCard className="h-4 w-4" /> Open the payment
                    </Button>
                  )
                )}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Customer & Order Info" />
            <CardBody className="grid grid-cols-2 gap-3.5">
              <div className="col-span-2">
                <Field label="Customer" value={order.customer_name_snapshot || "Walk-in Customer"} />
                {order.customer_phone_snapshot && (
                  <p className="text-xs text-slate-500">{order.customer_phone_snapshot}</p>
                )}
              </div>
              <Field label="Warehouse" value={order.warehouse_name} />
              <Field label="Branch" value={order.branch_name ?? "—"} />
              <Field label="Ordered on" value={order.source_label || "Not said"} />
              <Field label="Reference" value={order.customer_reference || "—"} />
              <Field label="Created By" value={order.created_by_email ?? "—"} />
              {order.confirmed_at && (
                <div className="col-span-2">
                  <Field label="Confirmed At" value={formatDateTime(order.confirmed_at)} />
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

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

function CreateFulfillmentModal({
  orderId,
  lines,
  onClose,
  onCreated,
}: {
  orderId: string;
  lines: { id: number; product_name?: string; sku_snapshot?: string; remaining_quantity: string }[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const { push } = useToast();
  const { data: warehouses } = useQuery({
    queryKey: ["warehouses", "options"],
    queryFn: () => warehousesApi.list({ page_size: 100 }),
  });
  const [warehouseId, setWarehouseId] = useState("");
  const [quantities, setQuantities] = useState<Record<number, string>>({});

  const fulfillable = lines.filter((l) => Number(l.remaining_quantity) > 0);

  // Pre-fill all remaining quantities automatically so fulfilling takes 1 click!
  useEffect(() => {
    const initial: Record<number, string> = {};
    for (const l of fulfillable) {
      initial[l.id] = String(Number(l.remaining_quantity));
    }
    setQuantities(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mutation = useMutation({
    mutationFn: () =>
      fulfillmentsApi.create({
        sales_order_id: orderId,
        warehouse_id: warehouseId || undefined,
        lines: fulfillable
          .filter((l) => Number(quantities[l.id]) > 0)
          .map((l) => ({ sales_order_line_id: l.id, quantity: quantities[l.id]! })),
      }),
    onSuccess: async (fulfillment) => {
      await fulfillmentsApi.post(fulfillment.id);
      onCreated();
      push({ variant: "success", title: "Stock fulfilled & posted", description: fulfillment.fulfillment_number });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't fulfill order", description: friendlyErrorMessage(err) }),
  });

  const warehouseOptions = (warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }));
  const anyQuantity = fulfillable.some((l) => Number(quantities[l.id]) > 0);

  return (
    <Modal
      open
      onClose={onClose}
      title="Fulfill Order Stock"
      description="Quantities are pre-filled with all remaining items. Adjust if doing a partial dispatch."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button loading={mutation.isPending} disabled={!anyQuantity} onClick={() => mutation.mutate()}>
            <PackageCheck className="h-4 w-4" /> Fulfill &amp; Deduct Stock
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Select
          label="Warehouse"
          placeholder="Order's default warehouse"
          value={warehouseId}
          onChange={(e) => setWarehouseId(e.target.value)}
          options={warehouseOptions}
        />
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2">Style / Variant</th>
                <th className="px-3 py-2 text-center">Remaining</th>
                <th className="px-3 py-2 text-right">Fulfill Now</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fulfillable.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2">
                    <p className="font-medium text-slate-900">{l.product_name ?? "—"}</p>
                    {l.sku_snapshot && <p className="font-mono text-[11px] text-slate-400">{l.sku_snapshot}</p>}
                  </td>
                  <td className="px-3 py-2 text-center font-medium text-slate-600">{Number(l.remaining_quantity)}</td>
                  <td className="px-3 py-2 text-right">
                    <input
                      type="number"
                      min="0"
                      max={l.remaining_quantity}
                      step="1"
                      className="h-9 w-24 rounded-lg border border-slate-300 px-2.5 text-right text-sm font-medium focus:border-brand-500 focus:outline-none"
                      value={quantities[l.id] ?? ""}
                      onChange={(e) => setQuantities((prev) => ({ ...prev, [l.id]: e.target.value }))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}

/** What is done now and then: one press further away than the next step. */
function MoreActions({ items }: { items: (false | { label: string; icon: LucideIcon; run: () => void; danger?: boolean })[] }) {
  const shown = items.filter((i) => i !== false);
  if (!shown.length) return null;
  return (
    <Dropdown
      className="w-52"
      trigger={({ open, toggle }) => (
        <Button variant="outline" className="px-2.5" aria-label="More actions" aria-expanded={open} onClick={toggle}>
          <Ellipsis className="h-4 w-4" />
        </Button>
      )}
    >
      {(close) =>
        shown.map(({ label, icon: Icon, run, danger }) => (
          <DropdownItem
            key={label}
            danger={danger}
            onClick={() => {
              close();
              run();
            }}
          >
            <Icon className="h-4 w-4" /> {label}
          </DropdownItem>
        ))
      }
    </Dropdown>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-medium text-slate-400">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-800">{value}</p>
    </div>
  );
}

function Row({
  label,
  value,
  bold,
  accent,
}: {
  label: string;
  value: string;
  bold?: boolean;
  accent?: string;
}) {
  return (
    <div
      className={`flex items-center justify-between text-sm ${
        bold ? "mt-1 border-t border-slate-200 pt-2.5 text-base font-bold text-slate-900" : accent || "text-slate-600"
      }`}
    >
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
