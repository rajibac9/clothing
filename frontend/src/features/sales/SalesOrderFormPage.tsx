import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { salesApi } from "@/api/services/sales";
import { branchesApi, warehousesApi } from "@/api/services/org";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";
import { CustomerPicker } from "@/components/patterns/CustomerPicker";
import { ProductPicker } from "@/components/patterns/ProductPicker";
import { useToast } from "@/components/ui/ToastProvider";
import { useTenant } from "@/app/providers/TenantProvider";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney } from "@/utils/format";
import type { SalesOrderLineInput } from "@/types/sales";

interface DraftLine extends SalesOrderLineInput {
  product: { id: string; name: string };
}

/** Sales-order-first checkout (spec section 22) -- a plain draft order a
 * back-office user builds line by line, distinct from POS's own
 * cart-first flow which posts directly to /pos/carts/ (see
 * docs/frontend/POS.md for why the two never share one form). */
export function SalesOrderFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { tenant } = useTenant();

  const { data: warehouses } = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list({ page_size: 100 }) });
  const { data: branches } = useQuery({ queryKey: ["branches", "options"], queryFn: () => branchesApi.list({ page_size: 100 }) });

  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null);
  const [warehouseId, setWarehouseId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [customerReference, setCustomerReference] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [pendingProduct, setPendingProduct] = useState<{ id: string; name: string } | null>(null);
  const [pendingQty, setPendingQty] = useState("1");
  const [pendingPrice, setPendingPrice] = useState("");

  const addLine = () => {
    if (!pendingProduct || Number(pendingQty) <= 0) return;
    setLines((prev) => [
      ...prev,
      { product: pendingProduct, product_id: pendingProduct.id, quantity: pendingQty, unit_price: pendingPrice || undefined },
    ]);
    setPendingProduct(null);
    setPendingQty("1");
    setPendingPrice("");
  };
  const removeLine = (index: number) => setLines((prev) => prev.filter((_, i) => i !== index));

  const mutation = useMutation({
    mutationFn: () =>
      salesApi.create({
        customer_id: customer?.id ?? null,
        warehouse_id: warehouseId,
        branch_id: branchId || null,
        currency: tenant?.currency ?? "NPR",
        customer_reference: customerReference,
        notes,
        lines: lines.map(({ product: _product, ...line }) => line),
      }),
    onSuccess: (order) => {
      void queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
      push({ variant: "success", title: "Sales order created", description: order.order_number });
      navigate(`/app/sales/${order.id}`);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create order", description: friendlyErrorMessage(err) }),
  });

  const warehouseOptions = (warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }));
  const branchOptions = (branches?.results ?? []).map((b) => ({ value: b.id, label: b.name }));
  const canSubmit = !!warehouseId;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader title="New Sales Order" breadcrumbs={[{ label: "Sales", to: "/app/sales" }, { label: "New" }]} />

      {mutation.isError && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

      <Card>
        <CardHeader title="Order Details" />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <CustomerPicker value={customer} onChange={setCustomer} />
          <Select label="Warehouse" required placeholder="Select warehouse" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} options={warehouseOptions} />
          <Select label="Branch" placeholder="No branch" value={branchId} onChange={(e) => setBranchId(e.target.value)} options={branchOptions} />
          <Input label="Customer Reference" placeholder="PO # or note" value={customerReference} onChange={(e) => setCustomerReference(e.target.value)} />
          <div className="sm:col-span-2">
            <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Lines" description="Add each product being sold." />
        <CardBody className="flex flex-col gap-3">
          {lines.length > 0 && (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-1.5">Product</th>
                  <th className="py-1.5">Qty</th>
                  <th className="py-1.5">Unit Price</th>
                  <th className="py-1.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((l, i) => (
                  <tr key={i}>
                    <td className="py-1.5">{l.product.name}</td>
                    <td className="py-1.5">{l.quantity}</td>
                    <td className="py-1.5">{l.unit_price ? formatMoney(l.unit_price, tenant?.currency) : "List price"}</td>
                    <td className="py-1.5 text-right">
                      <button type="button" onClick={() => removeLine(i)} className="text-slate-400 hover:text-danger-600">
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
            <Input label="Unit Price" type="number" step="0.01" placeholder="List price" value={pendingPrice} onChange={(e) => setPendingPrice(e.target.value)} />
            <div className="flex items-end">
              <Button type="button" variant="outline" onClick={addLine} disabled={!pendingProduct}>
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
          Create Order
        </Button>
      </div>
    </div>
  );
}
