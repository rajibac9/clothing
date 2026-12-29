import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { inventoryApi } from "@/api/services/inventory";
import { PageHeader } from "@/components/layout/PageHeader";
import { PieceLines, pieceCount, pieces, type PieceLine } from "@/components/patterns/PieceLines";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import { useWarehouses } from "@/hooks/useWarehouses";
import { friendlyErrorMessage } from "@/utils/apiError";

/** Pieces that came in without a purchase order. */
export function ReceiveStockPage() {
  const navigate = useNavigate();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const warehouses = useWarehouses();

  const [picked, setWarehouseId] = useState("");
  const warehouseId = picked || warehouses.first;
  const [lines, setLines] = useState<PieceLine[]>([]);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const count = pieceCount(lines);

  const mutation = useMutation({
    mutationFn: async () => {
      // One after another. A piece that is counted leaves the list, so after a
      // failure the same button continues with the rest and counts nothing twice.
      for (const l of lines) {
        await inventoryApi.receiveStock({ warehouse_id: warehouseId, product_id: l.product.id, variant_id: l.product.variant_id ?? undefined, quantity: l.quantity, reason, notes });
        setLines((left) => left.filter((x) => x.key !== l.key));
      }
      return count;
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["inventory-balances"] }),
    onSuccess: (n) => {
      push({ variant: "success", title: "Stock received", description: `${pieces(n)} added.` });
      navigate("/app/inventory");
    },
  });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <PageHeader title="Receive stock" description="Count in the pieces that came without a purchase order: a restock, or what you already have." breadcrumbs={[{ label: "In stock", to: "/app/inventory" }, { label: "Receive" }]} />
      {mutation.isError && (
        <Alert variant="danger" title="Not everything was counted in">
          {friendlyErrorMessage(mutation.error)} What is still in the list was not added.
        </Alert>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_20rem]">
        <Card>
          <CardHeader title="Pieces" />
          <CardBody>
            <PieceLines lines={lines} onChange={setLines} />
          </CardBody>
        </Card>
        <Card className="lg:sticky lg:top-6">
          <CardHeader title="Where and why" />
          <CardBody className="flex flex-col gap-4">
            <Select label="Warehouse" required value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} options={warehouses.options} />
            <Input label="Reason" placeholder="New season, opening stock" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Textarea label="Note" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <Button className="mt-1 w-full" disabled={!warehouseId || !count || lines.some((l) => !(Number(l.quantity) > 0))} loading={mutation.isPending} onClick={() => mutation.mutate()}>
              Receive stock
            </Button>
            {count > 0 && <p className="text-center text-[13px] text-slate-500">{pieces(count)} will be added.</p>}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
