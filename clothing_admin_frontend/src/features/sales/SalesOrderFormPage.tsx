import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { branchesApi, warehousesApi } from "@/api/services/org";
import { salesApi } from "@/api/services/sales";
import { useTenant } from "@/app/providers/TenantProvider";
import { PageHeader } from "@/components/layout/PageHeader";
import { CustomerPicker } from "@/components/patterns/CustomerPicker";
import { PieceLines, pieces, plainDecimal, type PieceLine } from "@/components/patterns/PieceLines";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { SumRow } from "@/components/ui/SumRow";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";
import type { SalesOrderLineInput } from "@/types/sales";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney } from "@/utils/format";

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

  const [lines, setLines] = useState<PieceLine[]>([]);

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

  const totals = useMemo(() => {
    let totalPieces = 0;
    let linesSubtotal = 0;
    let lineDiscounts = 0;

    for (const l of lines) {
      const qty = Number(l.quantity) || 0;
      const price = Number(l.price) || 0;
      const disc = Number(l.discount) || 0;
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
        product_id: l.product.id,
        variant_id: l.product.variant_id ?? undefined,
        quantity: l.quantity,
        unit_price: l.price || undefined,
        discount_amount: l.discount && Number(l.discount) > 0 ? l.discount : undefined,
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
        title="New order"
        description="For somebody who orders by phone, in a message or in the shop."
        breadcrumbs={[{ label: "Orders", to: "/app/sales" }, { label: "New" }]}
      />

      {mutation.isError && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN (8 cols): Items Builder + Order Notes */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          <Card>
            <CardHeader title="Pieces" />
            <CardBody className="flex flex-col gap-4">
              <PieceLines lines={lines} onChange={setLines} priceLabel="Price" startPrice={(p) => plainDecimal(p.selling_price) || "0"} withDiscount currency={currency} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Delivery, discount and notes" />
            <CardBody className="flex flex-col gap-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Discount on the whole order"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={orderDiscount}
                  onChange={(e) => setOrderDiscount(e.target.value)}
                />
                <Input
                  label="Delivery fee"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={shippingAmount}
                  onChange={(e) => setShippingAmount(e.target.value)}
                />
              </div>
              <Textarea
                label="Note"
                placeholder="Gift wrap, a shorter sleeve, a good time to deliver"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </CardBody>
          </Card>
        </div>

        {/* RIGHT COLUMN (4 cols, sticky): Customer & Fulfillment + Live Summary */}
        <div className="flex flex-col gap-5 lg:sticky lg:top-6 lg:col-span-4">
          <Card>
            <CardHeader title="Who and where" />
            <CardBody className="flex flex-col gap-3.5">
              <CustomerPicker value={customer} onChange={setCustomer} />
              <Select
                label="Warehouse"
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
                label="Reference"
                hint="Their own number, if they gave you one"
                value={customerReference}
                onChange={(e) => setCustomerReference(e.target.value)}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="To pay" />
            <CardBody className="flex flex-col gap-3">
              <div className="flex flex-col gap-2">
                <SumRow label={pieces(totals.totalPieces)} value={formatMoney(String(totals.linesSubtotal), currency)} />
                {totals.totalDiscount > 0 && <SumRow label="Discount" value={`− ${formatMoney(String(totals.totalDiscount), currency)}`} tone="good" />}
                {totals.shipping > 0 && <SumRow label="Delivery" value={formatMoney(String(totals.shipping), currency)} />}
                <SumRow label="Total" value={formatMoney(String(totals.grandTotal), currency)} total />
              </div>

              <div className="mt-2 flex flex-col gap-2">
                {canConfirm && (
                  <Button
                    className="w-full justify-center"
                    disabled={!canCreateAndConfirm}
                    loading={mutation.isPending}
                    onClick={() => mutation.mutate(true)}
                  >
                    Create order
                  </Button>
                )}
                <Button
                  className="w-full justify-center"
                  variant={canConfirm ? "outline" : "primary"}
                  disabled={!canSaveDraft}
                  loading={mutation.isPending}
                  onClick={() => mutation.mutate(false)}
                >
                  Save as a draft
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
