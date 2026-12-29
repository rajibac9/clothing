import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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

export function ReceiveStockPage() {
  const navigate = useNavigate();
  const { push } = useToast();
  const queryClient = useQueryClient();

  const { data: warehouses } = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list({ page_size: 100 }) });

  const [warehouseId, setWarehouseId] = useState("");
  const [product, setProduct] = useState<{ id: string; name: string; variant_id?: string | null } | null>(null);
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  const mutation = useMutation({
    mutationFn: () =>
      inventoryApi.receiveStock({
        warehouse_id: warehouseId,
        product_id: product!.id,
        variant_id: product?.variant_id ?? undefined,
        quantity,
        reason,
        notes,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["inventory-balances"] });
      push({ variant: "success", title: "Stock received" });
      navigate("/app/inventory");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't receive stock", description: friendlyErrorMessage(err) }),
  });

  const canSubmit = warehouseId && product && Number(quantity) > 0;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <PageHeader title="Receive Stock" breadcrumbs={[{ label: "Inventory", to: "/app/inventory" }, { label: "Receive" }]} />
      <Card>
        <CardHeader title="Stock Receipt" description="Add stock received outside of a purchase order (e.g. a manual restock)." />
        <CardBody className="flex flex-col gap-4">
          {mutation.isError && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}
          <Select
            label="Warehouse"
            required
            placeholder="Select warehouse"
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
            options={(warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }))}
          />
          <ProductPicker value={product} onChange={setProduct} />
          <Input label="Quantity" type="number" required min="0.0001" step="0.0001" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          <Input label="Reason" placeholder="e.g. Manual restock" value={reason} onChange={(e) => setReason(e.target.value)} />
          <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </CardBody>
      </Card>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => navigate(-1)}>
          Cancel
        </Button>
        <Button disabled={!canSubmit} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          Receive Stock
        </Button>
      </div>
    </div>
  );
}
