import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { purchasingApi } from "@/api/services/purchasing";
import { useTenant } from "@/app/providers/TenantProvider";
import { PageHeader } from "@/components/layout/PageHeader";
import { PieceLines, lineTotal, pieceCount, pieces, plainDecimal, type PieceLine } from "@/components/patterns/PieceLines";
import { SupplierPicker } from "@/components/patterns/SupplierPicker";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { SumRow } from "@/components/ui/SumRow";
import { useToast } from "@/components/ui/ToastProvider";
import { useWarehouses } from "@/hooks/useWarehouses";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney } from "@/utils/format";

export function PurchaseOrderFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { tenant } = useTenant();
  const warehouses = useWarehouses();

  const [supplier, setSupplier] = useState<{ id: string; name: string } | null>(null);
  const [picked, setWarehouseId] = useState("");
  const warehouseId = picked || warehouses.first;
  const [expected, setExpected] = useState("");
  const [supplierReference, setSupplierReference] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<PieceLine[]>([]);
  const count = pieceCount(lines);

  const mutation = useMutation({
    mutationFn: () =>
      purchasingApi.create({
        supplier_id: supplier!.id,
        warehouse_id: warehouseId,
        expected_delivery_date: expected || null,
        supplier_reference: supplierReference,
        currency: tenant?.currency,
        notes,
        lines: lines.map((l) => ({ product_id: l.product.id, variant_id: l.product.variant_id ?? undefined, quantity: l.quantity, unit_cost: l.price || undefined })),
      }),
    onSuccess: (po) => {
      void queryClient.invalidateQueries({ queryKey: ["purchase-orders"] });
      push({ variant: "success", title: "Purchase order created", description: po.po_number });
      navigate(`/app/purchases/${po.id}`);
    },
  });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <PageHeader title="New purchase order" description="What you ask a supplier to send. Stock is added when it arrives." breadcrumbs={[{ label: "Purchases", to: "/app/purchases" }, { label: "New" }]} />
      {mutation.isError && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader title="Pieces" />
            <CardBody>
              <PieceLines lines={lines} onChange={setLines} priceLabel="Cost of one" startPrice={(p) => plainDecimal(p.cost_price)} currency={tenant?.currency} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Note to the supplier" />
            <CardBody>
              <Textarea aria-label="Note to the supplier" placeholder="Fabric, labels, packing" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </CardBody>
          </Card>
        </div>
        <div className="flex flex-col gap-5 lg:sticky lg:top-6">
          <Card>
            <CardHeader title="From whom, to where" />
            <CardBody className="flex flex-col gap-4">
              <SupplierPicker value={supplier} onChange={setSupplier} />
              <Select label="Arrives at" required value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} options={warehouses.options} />
              <Input label="Expected on" type="date" value={expected} onChange={(e) => setExpected(e.target.value)} />
              <Input label="Their number" hint="The quote or bill number the supplier gave you" value={supplierReference} onChange={(e) => setSupplierReference(e.target.value)} />
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex flex-col gap-2">
              <SumRow label={count ? pieces(count) : "No pieces yet"} value="" />
              <SumRow label="Total" value={formatMoney(String(lines.reduce((sum, l) => sum + lineTotal(l), 0)), tenant?.currency)} total />
              <Button className="mt-3 w-full" disabled={!supplier || !warehouseId} loading={mutation.isPending} onClick={() => mutation.mutate()}>
                Create purchase order
              </Button>
              {!supplier && <p className="text-center text-[13px] text-slate-500">Choose a supplier first.</p>}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
