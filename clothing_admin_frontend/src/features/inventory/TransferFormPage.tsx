import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { inventoryApi } from "@/api/services/inventory";
import { warehousesApi } from "@/api/services/org";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProductPicker } from "@/components/patterns/ProductPicker";
import { useToast } from "@/components/ui/ToastProvider";
import { friendlyErrorMessage } from "@/utils/apiError";

interface DraftLine {
  product: { id: string; name: string; variant_id?: string | null };
  quantity: string;
}

/** UI flow follows spec section 20's own diagram: From Warehouse ->
 * Product -> Quantity -> To Warehouse -> Submit. Status thereafter
 * (draft/pending/approved/completed/cancelled) is whatever the backend's
 * own StockTransfer workflow reports -- never re-implemented here. */
export function TransferFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();

  const { data: warehouses } = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list({ page_size: 100 }) });

  const [source, setSource] = useState("");
  const [destination, setDestination] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [pendingProduct, setPendingProduct] = useState<{ id: string; name: string; variant_id?: string | null } | null>(null);
  const [pendingQty, setPendingQty] = useState("");

  const addLine = () => {
    if (!pendingProduct || Number(pendingQty) <= 0) return;
    setLines((prev) => [...prev, { product: pendingProduct, quantity: pendingQty }]);
    setPendingProduct(null);
    setPendingQty("");
  };

  const mutation = useMutation({
    mutationFn: () =>
      inventoryApi.createTransfer({
        source_warehouse_id: source,
        destination_warehouse_id: destination,
        reference,
        notes,
        lines: lines.map((l) => ({
          product_id: l.product.id,
          variant_id: l.product.variant_id ?? undefined,
          quantity: l.quantity,
        })),
      }),
    onSuccess: (transfer) => {
      void queryClient.invalidateQueries({ queryKey: ["stock-transfers"] });
      push({ variant: "success", title: "Transfer created" });
      navigate(`/app/inventory/transfers/${transfer.id}`);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create transfer", description: friendlyErrorMessage(err) }),
  });

  const warehouseOptions = (warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }));
  const canSubmit = source && destination && source !== destination && lines.length > 0;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <PageHeader title="New Stock Transfer" breadcrumbs={[{ label: "Transfers", to: "/app/inventory/transfers" }, { label: "New" }]} />

      {mutation.isError && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

      <Card>
        <CardHeader title="Route" />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label="From Warehouse" required placeholder="Select" value={source} onChange={(e) => setSource(e.target.value)} options={warehouseOptions} />
          <Select label="To Warehouse" required placeholder="Select" value={destination} onChange={(e) => setDestination(e.target.value)} options={warehouseOptions} />
          {source && destination && source === destination && (
            <div className="sm:col-span-2">
              <Alert variant="warning">Source and destination warehouses must be different.</Alert>
            </div>
          )}
          <Input label="Reference" value={reference} onChange={(e) => setReference(e.target.value)} />
          <div className="sm:col-span-2">
            <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Products" description="Add every product line to move." />
        <CardBody className="flex flex-col gap-4">
          {lines.length > 0 && (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">
              {lines.map((l, i) => (
                <li key={i} className="flex items-center justify-between px-3 py-2 text-sm">
                  <span>{l.product.name}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500">Qty {l.quantity}</span>
                    <button aria-label="Remove" title="Remove" type="button" onClick={() => setLines((prev) => prev.filter((_, idx) => idx !== i))} className="text-slate-400 hover:text-danger-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <ProductPicker value={pendingProduct} onChange={setPendingProduct} />
            </div>
            <div className="w-28">
              <Input label="Qty" type="number" min="0.0001" step="0.0001" value={pendingQty} onChange={(e) => setPendingQty(e.target.value)} />
            </div>
            <Button type="button" variant="outline" onClick={addLine} disabled={!pendingProduct || !pendingQty}>
              Add
            </Button>
          </div>
        </CardBody>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => navigate(-1)}>
          Cancel
        </Button>
        <Button disabled={!canSubmit} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          Submit Transfer
        </Button>
      </div>
    </div>
  );
}
