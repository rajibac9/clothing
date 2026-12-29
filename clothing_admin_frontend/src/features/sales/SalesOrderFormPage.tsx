import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  FileText,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { branchesApi, warehousesApi } from "@/api/services/org";
import { salesApi } from "@/api/services/sales";
import { useTenant } from "@/app/providers/TenantProvider";
import { PageHeader } from "@/components/layout/PageHeader";
import { CustomerPicker } from "@/components/patterns/CustomerPicker";
import { ProductPicker, type PickedProduct } from "@/components/patterns/ProductPicker";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { getColorSwatchStyle, isColorAttribute } from "@/features/products/colorSwatches";
import { useCan } from "@/permissions/useCan";
import type { SalesOrderLineInput } from "@/types/sales";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney, resolveMediaUrl } from "@/utils/format";

const SOURCES = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "instagram", label: "Instagram" },
  { value: "facebook", label: "Facebook" },
  { value: "tiktok", label: "TikTok" },
  { value: "viber", label: "Viber" },
  { value: "phone", label: "Phone call" },
  { value: "walk_in", label: "Walk-in" },
  { value: "other", label: "Other" },
];

interface DraftLine {
  key: string;
  product: PickedProduct;
  product_id: string;
  variant_id?: string;
  quantity: string;
  unit_price: string;
  discount_amount: string;
}

function cleanDecimal(value?: string | null): string {
  if (!value) return "";
  const num = Number(value);
  if (!Number.isFinite(num)) return value;
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/0$/, "");
}

export function SalesOrderFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { tenant } = useTenant();
  const { can } = useCan();
  const canConfirm = can(PERMISSIONS.order.confirm);
  const currency = tenant?.currency ?? "NPR";

  const { data: warehouses } = useQuery({
    queryKey: ["warehouses", "options"],
    queryFn: () => warehousesApi.list({ page_size: 100 }),
  });
  const { data: branches } = useQuery({
    queryKey: ["branches", "options"],
    queryFn: () => branchesApi.list({ page_size: 100 }),
  });

  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null);
  const [warehouseId, setWarehouseId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [customerReference, setCustomerReference] = useState("");
  const [source, setSource] = useState("");
  const [orderDiscount, setOrderDiscount] = useState("");
  const [shippingAmount, setShippingAmount] = useState("");
  const [notes, setNotes] = useState("");

  const [lines, setLines] = useState<DraftLine[]>([]);

  // Auto-select default warehouse & branch so staff don't have to pick them on every order.
  useEffect(() => {
    const whList = warehouses?.results ?? [];
    if (!warehouseId && whList.length > 0) {
      setWarehouseId(whList[0]!.id);
    }
  }, [warehouses, warehouseId]);

  useEffect(() => {
    const brList = branches?.results ?? [];
    if (!branchId && brList.length > 0) {
      setBranchId(brList[0]!.id);
    }
  }, [branches, branchId]);

  /** Picking any product or Size/Color variant adds it straight into the order
   * (incrementing quantity if already present) so the Order Summary updates
   * immediately without an extra "+ Add" step. */
  const handlePickProduct = (picked: PickedProduct | null) => {
    if (!picked) return;
    const lineKey = `${picked.id}:${picked.variant_id ?? "base"}`;
    const priceToUse = cleanDecimal(picked.selling_price) || "0";

    setLines((prev) => {
      const existingIdx = prev.findIndex((l) => l.key === lineKey);
      if (existingIdx >= 0) {
        return prev.map((l, idx) =>
          idx === existingIdx ? { ...l, quantity: String((Number(l.quantity) || 0) + 1) } : l,
        );
      }
      return [
        ...prev,
        {
          key: lineKey,
          product: picked,
          product_id: picked.id,
          variant_id: picked.variant_id ?? undefined,
          quantity: "1",
          unit_price: priceToUse,
          discount_amount: "",
        },
      ];
    });
  };

  const updateLine = (idx: number, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const stepQty = (idx: number, delta: number) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const next = Math.max(1, (Number(l.quantity) || 1) + delta);
        return { ...l, quantity: String(next) };
      }),
    );
  };

  const removeLine = (index: number) => setLines((prev) => prev.filter((_, i) => i !== index));

  const totals = useMemo(() => {
    let totalPieces = 0;
    let linesSubtotal = 0;
    let lineDiscounts = 0;

    for (const l of lines) {
      const qty = Number(l.quantity) || 0;
      const price = Number(l.unit_price) || 0;
      const disc = Number(l.discount_amount) || 0;
      totalPieces += qty;
      linesSubtotal += qty * price;
      lineDiscounts += disc;
    }

    const extraDiscount = Number(orderDiscount) || 0;
    const shipping = Number(shippingAmount) || 0;
    const totalDiscount = lineDiscounts + extraDiscount;
    const grandTotal = Math.max(0, linesSubtotal - totalDiscount + shipping);

    return { totalPieces, linesSubtotal, totalDiscount, shipping, grandTotal };
  }, [lines, orderDiscount, shippingAmount]);

  const mutation = useMutation({
    mutationFn: async (confirmAfterCreate: boolean) => {
      const payloadLines: SalesOrderLineInput[] = lines.map((l) => ({
        product_id: l.product_id,
        variant_id: l.variant_id,
        quantity: l.quantity,
        unit_price: l.unit_price || undefined,
        discount_amount: l.discount_amount && Number(l.discount_amount) > 0 ? l.discount_amount : undefined,
      }));

      const order = await salesApi.create({
        customer_id: customer?.id ?? null,
        warehouse_id: warehouseId,
        branch_id: branchId || null,
        currency,
        discount_amount: orderDiscount && Number(orderDiscount) > 0 ? orderDiscount : undefined,
        shipping_amount: shippingAmount && Number(shippingAmount) > 0 ? shippingAmount : undefined,
        customer_reference: customerReference,
        source: source || undefined,
        notes,
        lines: payloadLines,
      });

      if (confirmAfterCreate) {
        try {
          const confirmed = await salesApi.confirm(order.id);
          return { order: confirmed, confirmed: true, confirmError: null as unknown };
        } catch (err) {
          return { order, confirmed: false, confirmError: err };
        }
      }

      return { order, confirmed: false, confirmError: null as unknown };
    },
    onSuccess: ({ order, confirmed, confirmError }) => {
      void queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
      if (confirmError) {
        push({
          variant: "warning",
          title: `Saved draft ${order.order_number}`,
          description: `Could not auto-confirm: ${friendlyErrorMessage(confirmError)}`,
        });
      } else {
        push({
          variant: "success",
          title: confirmed ? `Order ${order.order_number} confirmed` : `Draft order ${order.order_number} created`,
        });
      }
      navigate(`/app/sales/${order.id}`);
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't create order", description: friendlyErrorMessage(err) }),
  });

  const warehouseOptions = (warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }));
  const branchOptions = (branches?.results ?? []).map((b) => ({ value: b.id, label: b.name }));
  const canSaveDraft = Boolean(warehouseId);
  const canCreateAndConfirm = Boolean(warehouseId && lines.length > 0);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <PageHeader
        title="New Sales Order"
        description="Add clothing styles & variants, adjust prices or discounts, and confirm in one step."
        breadcrumbs={[{ label: "Sales Orders", to: "/app/sales" }, { label: "New Order" }]}
      />

      {mutation.isError && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN (8 cols): Items Builder + Order Notes */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          <Card>
            <CardHeader
              title="Order Items"
              description="Search by style name, SKU, or barcode — Size & Color variants and selling prices load automatically."
              action={
                lines.length > 0 && (
                  <Badge status="info">
                    {lines.length} line{lines.length === 1 ? "" : "s"} • {totals.totalPieces} pc
                    {totals.totalPieces === 1 ? "" : "s"}
                  </Badge>
                )
              }
            />
            <CardBody className="flex flex-col gap-4">
              {/* Instant Search & Add Bar */}
              <div className="rounded-xl border border-brand-200/80 bg-brand-50/30 p-3.5">
                <ProductPicker
                  label="Add Style / Variant (click any item to add immediately)"
                  value={null}
                  onChange={handlePickProduct}
                />
              </div>

              {/* Added Lines Table */}
              {lines.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-10 text-center">
                  <ShoppingBag className="h-8 w-8 text-slate-300" />
                  <p className="mt-2 text-sm font-medium text-slate-700">No items added to this order yet</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Search a clothing style above and click a Size / Color variant — it will be added automatically.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                      <tr>
                        <th className="px-3.5 py-2.5">Style / Variant</th>
                        <th className="px-3 py-2.5 text-center">Quantity</th>
                        <th className="px-3 py-2.5">Unit Price</th>
                        <th className="px-3 py-2.5">Discount</th>
                        <th className="px-3.5 py-2.5 text-right">Line Total</th>
                        <th className="w-10 px-2 py-2.5" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-surface">
                      {lines.map((l, idx) => {
                        const qty = Number(l.quantity) || 0;
                        const price = Number(l.unit_price) || 0;
                        const disc = Number(l.discount_amount) || 0;
                        const lineTotal = Math.max(0, qty * price - disc);
                        const colorAttr = l.product.attributes?.find((a) => isColorAttribute(a.attribute_name));
                        const swatch = colorAttr ? getColorSwatchStyle(colorAttr.option_value) : null;

                        return (
                          <tr key={l.key} className="hover:bg-slate-50/60">
                            <td className="px-3.5 py-2.5">
                              <div className="flex items-center gap-2.5">
                                {l.product.image_url ? (
                                  <img
                                    src={resolveMediaUrl(l.product.image_url)}
                                    alt={l.product.name}
                                    className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
                                  />
                                ) : (
                                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100">
                                    <Package className="h-4 w-4 text-slate-400" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    {swatch && (
                                      <span
                                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${swatch.isLight ? "border border-slate-300" : ""}`}
                                        style={{ background: swatch.background }}
                                      />
                                    )}
                                    <p className="truncate font-medium text-slate-900">{l.product.name}</p>
                                  </div>
                                  {l.product.sku && (
                                    <p className="font-mono text-[11px] text-slate-400">{l.product.sku}</p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="mx-auto flex w-fit items-center rounded-lg border border-slate-200 bg-surface">
                                <button aria-label="One less" title="One less"
                                  type="button"
                                  onClick={() => stepQty(idx, -1)}
                                  className="flex h-7 w-7 items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <input
                                  type="number"
                                  min="1"
                                  step="1"
                                  value={l.quantity}
                                  onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                                  className="h-7 w-12 border-x border-slate-200 text-center text-xs font-semibold text-slate-900 focus:outline-none"
                                />
                                <button aria-label="One more" title="One more"
                                  type="button"
                                  onClick={() => stepQty(idx, 1)}
                                  className="flex h-7 w-7 items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={l.unit_price}
                                onChange={(e) => updateLine(idx, { unit_price: e.target.value })}
                                className="h-8 w-24 rounded-md border border-slate-200 px-2 text-xs font-medium text-slate-900 focus:border-brand-500 focus:outline-none"
                              />
                            </td>
                            <td className="px-3 py-2.5">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0"
                                value={l.discount_amount}
                                onChange={(e) => updateLine(idx, { discount_amount: e.target.value })}
                                className="h-8 w-20 rounded-md border border-slate-200 px-2 text-xs text-slate-700 focus:border-brand-500 focus:outline-none"
                              />
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-semibold text-slate-900">
                              {formatMoney(String(lineTotal), currency)}
                            </td>
                            <td className="px-2 py-2.5 text-right">
                              <button
                                type="button"
                                title="Remove item"
                                onClick={() => removeLine(idx)}
                                className="rounded p-1 text-slate-400 hover:bg-danger-50 hover:text-danger-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Adjustments & Order Notes" description="Optional delivery fee, extra discount, or customer instructions." />
            <CardBody className="flex flex-col gap-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label={`Order-Level Discount (${currency})`}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={orderDiscount}
                  onChange={(e) => setOrderDiscount(e.target.value)}
                />
                <Input
                  label={`Delivery / Shipping Charge (${currency})`}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={shippingAmount}
                  onChange={(e) => setShippingAmount(e.target.value)}
                />
              </div>
              <Textarea
                label="Notes (Optional)"
                placeholder="Alteration notes, gift wrapping, delivery timing, or special requests..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </CardBody>
          </Card>
        </div>

        {/* RIGHT COLUMN (4 cols, sticky): Customer & Fulfillment + Live Summary */}
        <div className="flex flex-col gap-5 lg:sticky lg:top-6 lg:col-span-4">
          <Card>
            <CardHeader
              title="Customer & Fulfillment"
              action={
                !customer && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    <UserCheck className="h-3 w-3" /> Walk-in
                  </span>
                )
              }
            />
            <CardBody className="flex flex-col gap-3.5">
              <CustomerPicker value={customer} onChange={setCustomer} />
              <Select
                label="Fulfill From Warehouse"
                required
                placeholder="Select warehouse"
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                options={warehouseOptions}
              />
              <Select
                label="Branch"
                placeholder="No branch"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                options={branchOptions}
              />
              <Select label="Ordered on" value={source} onChange={(e) => setSource(e.target.value)} options={SOURCES} placeholder="Not said" />
              <Input
                label="Customer Reference / Bill Ref"
                placeholder="e.g. PO #"
                value={customerReference}
                onChange={(e) => setCustomerReference(e.target.value)}
              />
            </CardBody>
          </Card>

          <Card className="border-slate-200 ">
            <CardHeader title="Order Summary" />
            <CardBody className="flex flex-col gap-3">
              <div className="flex flex-col gap-2 text-sm">
                <div className="flex items-center justify-between text-slate-600">
                  <span>
                    Items ({lines.length} style{lines.length === 1 ? "" : "s"}, {totals.totalPieces} pc
                    {totals.totalPieces === 1 ? "" : "s"})
                  </span>
                  <span className="font-medium text-slate-900">
                    {formatMoney(String(totals.linesSubtotal), currency)}
                  </span>
                </div>
                {totals.totalDiscount > 0 && (
                  <div className="flex items-center justify-between text-success-700">
                    <span>Discount</span>
                    <span className="font-medium">− {formatMoney(String(totals.totalDiscount), currency)}</span>
                  </div>
                )}
                {totals.shipping > 0 && (
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Delivery / Shipping</span>
                    <span className="font-medium">{formatMoney(String(totals.shipping), currency)}</span>
                  </div>
                )}
                <div className="mt-1 flex items-baseline justify-between border-t border-slate-200 pt-3">
                  <span className="text-sm font-semibold text-slate-900">Estimated Total</span>
                  <span className="text-xl font-bold text-slate-900">
                    {formatMoney(String(totals.grandTotal), currency)}
                  </span>
                </div>
              </div>

              <div className="mt-2 flex flex-col gap-2">
                {canConfirm && (
                  <Button
                    className="w-full justify-center"
                    disabled={!canCreateAndConfirm}
                    loading={mutation.isPending}
                    onClick={() => mutation.mutate(true)}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Create &amp; Confirm Order
                  </Button>
                )}
                <Button
                  className="w-full justify-center"
                  variant={canConfirm ? "outline" : "primary"}
                  disabled={!canSaveDraft}
                  loading={mutation.isPending}
                  onClick={() => mutation.mutate(false)}
                >
                  <FileText className="h-4 w-4" /> Save as Draft
                </Button>
                <Button
                  className="w-full justify-center"
                  variant="ghost"
                  onClick={() => navigate("/app/sales")}
                >
                  Cancel
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
