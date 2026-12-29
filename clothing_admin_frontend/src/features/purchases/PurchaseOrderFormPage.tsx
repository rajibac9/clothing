import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { purchasingApi } from "@/api/services/purchasing";
import { warehousesApi } from "@/api/services/org";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProductPicker, type PickedProduct } from "@/components/patterns/ProductPicker";
import { SupplierPicker } from "@/components/patterns/SupplierPicker";
import { useToast } from "@/components/ui/ToastProvider";
import { useTenant } from "@/app/providers/TenantProvider";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney } from "@/utils/format";
import type { PurchaseOrderLineInput } from "@/types/purchasing";

interface DraftLine extends PurchaseOrderLineInput {
  product: PickedProduct;
}

export function PurchaseOrderFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { tenant } = useTenant();

  const { data: warehouses } = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list({ page_size: 100 }) });

  const [supplier, setSupplier] = useState<{ id: string; name: string } | null>(null);
  const [warehouseId, setWarehouseId] = useState("");
  const [expectedDelivery, setExpectedDelivery] = useState("");
  const [supplierReference, setSupplierReference] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [pendingProduct, setPendingProduct] = useState<PickedProduct | null>(null);
  const [pendingQty, setPendingQty] = useState("1");
  const [pendingCost, setPendingCost] = useState("");

  const addLine = () => {
    if (!pendingProduct || Number(pendingQty) <= 0) return;
    setLines((prev) => [
      ...prev,
      {
        product: pendingProduct,
        product_id: pendingProduct.id,
        variant_id: pendingProduct.variant_id ?? undefined,
        quantity: pendingQty,
        unit_cost: pendingCost || undefined,
      },
    ]);
    setPendingProduct(null);
    setPendingQty("1");
    setPendingCost("");
  };
  const removeLine = (i: number) => setLines((prev) => prev.filter((_, idx) => idx !== i));

  const mutation = useMutation({
    mutationFn: () =>
      purchasingApi.create({
        supplier_id: supplier!.id,
        warehouse_id: warehouseId,
        expected_delivery_date: expectedDelivery || null,
        supplier_reference: supplierReference,
        currency: tenant?.currency,
        notes,
        lines: lines.map(({ product: _product, ...line }) => line),
      }),
    onSuccess: (po) => {
      void queryClient.invalidateQueries({ queryKey: ["purchase-orders"] });
      push({ variant: "success", title: "Purchase order created", description: po.po_number });
      navigate(`/app/purchases/${po.id}`);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create purchase order", description: friendlyErrorMessage(err) }),
  });

  const warehouseOptions = (warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }));
  const canSubmit = !!supplier && !!warehouseId;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader title="New Purchase Order" breadcrumbs={[{ label: "Purchases", to: "/app/purchases" }, { label: "New" }]} />

      {mutation.isError && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

      <Card>
        <CardHeader title="Order Details" />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SupplierPicker value={supplier} onChange={setSupplier} />
          <Select label="Warehouse" required placeholder="Select warehouse" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} options={warehouseOptions} />
          <Input label="Expected Delivery" type="date" value={expectedDelivery} onChange={(e) => setExpectedDelivery(e.target.value)} />
          <Input label="Supplier Reference" value={supplierReference} onChange={(e) => setSupplierReference(e.target.value)} />
          <div className="sm:col-span-2">
            <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Lines" />
        <CardBody className="flex flex-col gap-3">
          {lines.length > 0 && (
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-400">
                <tr>
                  <th className="py-1.5">Product</th>
                  <th className="py-1.5">Qty</th>
                  <th className="py-1.5">Unit Cost</th>
                  <th className="py-1.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((l, i) => (
                  <tr key={i}>
                    <td className="py-1.5">{l.product.name}</td>
                    <td className="py-1.5">{l.quantity}</td>
                    <td className="py-1.5">{l.unit_cost ? formatMoney(l.unit_cost, tenant?.currency) : "-"}</td>
                    <td className="py-1.5 text-right">
                      <button aria-label="Remove" title="Remove" type="button" onClick={() => removeLine(i)} className="text-slate-400 hover:text-danger-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div className="grid grid-cols-1 gap-3 rounded-lg border border-dashed border-slate-300 p-3 sm:grid-cols-[1fr_100px_120px_auto]">
            <ProductPicker value={pendingProduct} onChange={setPendingProduct} />
            <Input label="Quantity" type="number" min="0" step="0.01" value={pendingQty} onChange={(e) => setPendingQty(e.target.value)} />
            <Input label="Unit Cost" type="number" step="0.01" value={pendingCost} onChange={(e) => setPendingCost(e.target.value)} />
            <div className="flex items-end">
              <Button type="button" variant="outline" disabled={!pendingProduct} onClick={addLine}>
                Add
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => navigate(-1)}>
          Cancel
        </Button>
        <Button disabled={!canSubmit} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          Create Purchase Order
        </Button>
      </div>
    </div>
  );
}
