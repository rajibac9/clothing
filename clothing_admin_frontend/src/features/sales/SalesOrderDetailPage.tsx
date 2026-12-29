import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileText,
  PackageCheck,
  Phone,
  Printer,
  Receipt,
  RotateCcw,
  Trash2,
  XCircle,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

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
import { Fact } from "@/components/ui/Fact";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { PieceName } from "@/components/patterns/PieceName";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { SumRow } from "@/components/ui/SumRow";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { PERMISSIONS } from "@/constants/permissions";
import { ShipmentPanel } from "@/features/shipping/ShipmentPanel";
import { useUrlState } from "@/hooks/useUrlState";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import { friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import type { SalesOrderLine } from "@/types/sales";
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
      push({ variant: "success", title: "Saved" });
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
      description: "The prices are fixed from now on, and the pieces are kept for this customer.",
      destructive: false,
      confirmLabel: "Confirm the order",
    },
    cancel: {
      title: "Cancel this order?",
      description: "The pieces go back on sale. You cannot open it again.",
      destructive: true,
      confirmLabel: "Cancel the order",
    },
    close: {
      title: "Close this order?",
      description: "It is delivered and paid, and nothing more is to be done.",
      destructive: false,
      confirmLabel: "Close the order",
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
        description={[order.customer_name_snapshot || "Walk-in customer", formatDate(order.order_date), order.source_label].filter(Boolean).join(" · ")}
        breadcrumbs={[{ label: "Orders", to: "/app/sales" }, { label: order.order_number }]}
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
                  <CheckCircle2 className="h-4 w-4" /> Confirm the order
                </Button>
              </Can>
            )}
            {actions.canFulfill && (
              <Can code={PERMISSIONS.fulfillment.create}>
                <Button onClick={() => setFulfillModalOpen(true)}>
                  <PackageCheck className="h-4 w-4" /> Take from stock
                </Button>
              </Can>
            )}
            {actions.canClose && (
              <Can code={PERMISSIONS.order.close}>
                <Button variant={unpaid ? "outline" : "primary"} onClick={() => setConfirmingAction("close")}>
                  <Check className="h-4 w-4" /> Close the order
                </Button>
              </Can>
            )}
            <MoreMenu
              actions={[
                actions.canBill && can(PERMISSIONS.document.generate) && { label: "Print a small receipt", icon: <Receipt className="h-4 w-4" />, onClick: () => generateDocMutation.mutate("sales_receipt") },
                order.status !== "draft" && order.status !== "cancelled" && can(PERMISSIONS.returnRecord.create) && { label: "Return or exchange", icon: <RotateCcw className="h-4 w-4" />, onClick: () => navigate(`/app/sales/returns/new?sales_order_id=${order.id}`) },
                actions.canCancel && can(PERMISSIONS.order.cancel) && { label: "Cancel the order", icon: <XCircle className="h-4 w-4" />, onClick: () => setConfirmingAction("cancel"), danger: true },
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
        <ol aria-label="How far it is" className="grid grid-cols-4 gap-1.5">
          {ORDER_STEPS.map((step, idx) => {
            const done = idx < currentStep || order.status === "closed";
            const now = idx === currentStep && order.status !== "closed";
            return (
              <li key={step.key} aria-current={now ? "step" : undefined} className="flex flex-col gap-2">
                <span aria-hidden className={cn("h-1 rounded-full", done || now ? "bg-brand-500" : "bg-slate-200")} />
                <span className={cn("flex items-center gap-1 text-[13px]", now ? "font-semibold text-slate-900" : done ? "text-slate-600" : "text-slate-500")}>
                  {done && <Check aria-label="Done:" className="h-3.5 w-3.5 text-brand-600" />}
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN (8 cols): Tabs & Tables */}
        <div className="flex flex-col gap-4 lg:col-span-8">
          <Tabs
            items={[
              { key: "lines", label: "Pieces", count: order.lines.length },
              { key: "fulfillments", label: "Stock taken", count: fulfillments?.results.length ?? 0 },
              { key: "delivery", label: "Delivery" },
              { key: "documents", label: "Bills and receipts", count: docs.length },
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
                        label="Add a piece"
                        value={null}
                        onChange={(picked) => picked && addLineInstant.mutate(picked)}
                      />
                    </div>
                  </Can>
                )}

                {order.lines.length === 0 ? (
                  <NoneYet>Nothing is in this order yet.</NoneYet>
                ) : (
                  <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Items">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
                        <tr>
                          <th className="px-5 py-3">Piece</th>
                          <th className="px-3 py-2.5 text-center">How many</th>
                          <th className="px-3 py-2.5 text-center">Taken from stock</th>
                          {order.lines[0]?.unit_price !== undefined && <th className="px-3 py-2.5 text-right">Price</th>}
                          {order.lines[0]?.line_total !== undefined && <th className="px-5 py-3 text-right">Total</th>}
                          {order.is_editable && <th className="w-10 px-2 py-2.5"><span className="sr-only">Remove</span></th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-surface">
                        {order.lines.map((l) => (
                          <tr key={l.id} className="hover:bg-slate-50/60">
                            <td className="px-5 py-3">
                              <PieceName name={l.product_name} options={l.options} sku={l.sku_snapshot} image={l.image_url} />
                            </td>
                            <td className="px-3 py-2.5 text-center font-medium text-slate-900">
                              {Number(l.quantity)}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span className={l.is_fully_fulfilled ? "text-success-700" : "text-slate-500"}>
                                {l.is_fully_fulfilled ? "all" : `${Number(l.fulfilled_quantity)} of ${Number(l.quantity)}`}
                              </span>
                            </td>
                            {l.unit_price !== undefined && (
                              <td className="px-3 py-2.5 text-right text-slate-700">
                                {formatMoney(l.unit_price, order.currency)}
                              </td>
                            )}
                            {l.line_total !== undefined && (
                              <td className="px-5 py-3 text-right font-semibold text-slate-900">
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
                title="Taken from stock"
                description="Every time pieces of this order left the warehouse."
                action={
                  actions.canFulfill && (
                    <Can code={PERMISSIONS.fulfillment.create}>
                      <Button size="sm" onClick={() => setFulfillModalOpen(true)}>
                        <PackageCheck className="h-3.5 w-3.5" /> Take from stock
                      </Button>
                    </Can>
                  )
                }
              />
              <CardBody>
                {!fulfillments || fulfillments.results.length === 0 ? (
                  <NoneYet>
                    {actions.canFulfill ? "Nothing yet. Take from stock when you pack the pieces." : "Nothing yet."}
                  </NoneYet>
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
                      {fulfillments.results.map((f) => (
                        <tr
                          key={f.id}
                          className="cursor-pointer hover:bg-slate-50"
                          onClick={() => navigate(`/app/sales/fulfillments/${f.id}`)}
                        >
                          <td className="py-2.5 font-medium text-slate-900">{f.fulfillment_number}</td>
                          <td className="py-2.5">{f.warehouse_name}</td>
                          <td className="py-2.5">
                            <StatusBadge value={f.status} />
                          </td>
                          <td className="py-2.5 text-slate-500">{formatDateTime(f.created_at)}</td>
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
                title="Bills and receipts"
                description="Each one opens as a PDF, ready to print or send."
                action={
                  actions.canBill && (
                    <Can code={PERMISSIONS.document.generate}>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          loading={generateDocMutation.isPending && generateDocMutation.variables === "sales_invoice"}
                          onClick={() => generateDocMutation.mutate("sales_invoice")}
                        >
                          <Printer className="h-3.5 w-3.5" /> Make a bill
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={generateDocMutation.isPending && generateDocMutation.variables === "sales_receipt"}
                          onClick={() => generateDocMutation.mutate("sales_receipt")}
                        >
                          <Receipt className="h-3.5 w-3.5" /> Small receipt
                        </Button>
                      </div>
                    </Can>
                  )
                }
              />
              <CardBody>
                {docs.length === 0 ? (
                  <NoneYet>No bill was made for this order yet.</NoneYet>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {docs.map((doc) => (
                      <div key={doc.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 items-center justify-center text-slate-400">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-slate-900">
                              {doc.title || doc.document_type.replace(/_/g, " ")}
                            </p>
                            <p className="text-xs text-slate-500">
                              {doc.reference_number || doc.document_type.replace(/_/g, " ")} · {formatDateTime(doc.created_at)}
                            </p>
                          </div>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => void documentsApi.openDocument(doc.id)}>
                          <ExternalLink className="h-3.5 w-3.5" /> Open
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
              <CardHeader title="Notes" />
              <CardBody className="flex flex-col gap-3 text-sm text-slate-700">
                <div>
                  <p className="text-[13px] text-slate-500">The customer can read this</p>
                  <p className="mt-1">{order.notes || "Nothing written."}</p>
                </div>
                {order.internal_notes !== undefined && (
                  <div>
                    <p className="text-[13px] text-slate-500">Only the shop can read this</p>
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
              {order.subtotal !== undefined && <SumRow label="Pieces" value={formatMoney(order.subtotal, order.currency)} />}
              {Number(order.discount_amount || 0) > 0 && (
                <SumRow label="Discount" value={`− ${formatMoney(order.discount_amount!, order.currency)}`} tone="good" />
              )}
              {Number(order.tax_amount || 0) > 0 && (
                <SumRow label="Tax" value={formatMoney(order.tax_amount!, order.currency)} />
              )}
              {Number(order.shipping_amount || 0) > 0 && (
                <SumRow label="Delivery" value={formatMoney(order.shipping_amount!, order.currency)} />
              )}
              <SumRow label="Total" value={formatMoney(order.total_amount, order.currency)} total />
              {payment && Number(payment.amount_paid) > 0 && <SumRow label="Paid" value={formatMoney(payment.amount_paid, order.currency)} />}
              {payment && Number(payment.amount_refunded) > 0 && <SumRow label="Sent back" value={formatMoney(payment.amount_refunded, order.currency)} />}
              {payment && unpaid && <SumRow label="Still to pay" value={formatMoney(due, order.currency)} total />}

              <div className="mt-2 empty:hidden">
                {unpaid ? (
                  <Can code={PERMISSIONS.payment.create}>
                    <Button className="w-full" variant={order.status === "fulfilled" ? "primary" : "outline"} loading={recordPayment.isPending} onClick={() => recordPayment.mutate()}>
                      <CreditCard className="h-4 w-4" /> Record payment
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
            <CardHeader title="Customer" />
            <CardBody className="flex flex-col gap-4">
              <div className="text-sm">
                {order.customer_id ? (
                  <Link to={`/app/customers/${order.customer_id}`} className="font-semibold text-slate-900 hover:underline">
                    {order.customer_name_snapshot}
                  </Link>
                ) : (
                  <p className="font-semibold text-slate-900">{order.customer_name_snapshot || "Walk-in customer"}</p>
                )}
                {order.customer_phone_snapshot && (
                  <a href={`tel:${order.customer_phone_snapshot}`} className="mt-1 flex w-fit items-center gap-1.5 text-slate-600 hover:text-slate-900">
                    <Phone aria-hidden className="h-3.5 w-3.5" /> {order.customer_phone_snapshot}
                  </a>
                )}
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-4 border-t border-slate-100 pt-4">
                <Fact label="Ordered on" value={order.source_label || ""} />
                <Fact label="From" value={order.warehouse_name} />
                {order.branch_name && <Fact label="Branch" value={order.branch_name} />}
                {order.confirmed_at && <Fact label="Confirmed" value={formatDateTime(order.confirmed_at)} />}
                {order.created_by_email && (
                  <div className="col-span-2">
                    <Fact label="Written by" value={order.created_by_email} />
                  </div>
                )}
                {order.customer_reference && (
                  <div className="col-span-2">
                    <Fact label="Reference" value={order.customer_reference} />
                  </div>
                )}
              </div>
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
  lines: SalesOrderLine[];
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
      push({ variant: "success", title: "Taken from stock", description: fulfillment.fulfillment_number });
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
      title="Take the pieces from stock"
      description="Everything still to send is filled in. Lower a number if only part of it goes now."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button loading={mutation.isPending} disabled={!anyQuantity} onClick={() => mutation.mutate()}>
            <PackageCheck className="h-4 w-4" /> Take from stock
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Select
          label="Warehouse"
          placeholder="The order's own warehouse"
          value={warehouseId}
          onChange={(e) => setWarehouseId(e.target.value)}
          options={warehouseOptions}
        />
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
              <tr>
                <th className="px-3 py-2">Piece</th>
                <th className="px-3 py-2 text-center">Still to send</th>
                <th className="px-3 py-2 text-right">Now</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fulfillable.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2">
                    <PieceName name={l.product_name} options={l.options} sku={l.sku_snapshot} image={l.image_url} />
                  </td>
                  <td className="px-3 py-2 text-center font-medium text-slate-600">{Number(l.remaining_quantity)}</td>
                  <td className="px-3 py-2 text-right">
                    <input
                      type="number"
                      min="0"
                      max={l.remaining_quantity}
                      step="1"
                      aria-label={`How many of ${l.product_name}`}
                      className="h-9 w-24 px-2.5 text-right"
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
