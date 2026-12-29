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

/** Pieces that go from one warehouse to another. Somebody approves it, and they
 * are counted at the new place when it is marked as arrived. */
export function TransferFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const warehouses = useWarehouses();

  const [from, setFrom] = useState("");
  const source = from || warehouses.first;
  const [destination, setDestination] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<PieceLine[]>([]);
  const count = pieceCount(lines);

  const mutation = useMutation({
    mutationFn: () =>
      inventoryApi.createTransfer({
        source_warehouse_id: source,
        destination_warehouse_id: destination,
        reference,
        notes,
        lines: lines.map((l) => ({ product_id: l.product.id, variant_id: l.product.variant_id ?? undefined, quantity: l.quantity })),
      }),
    onSuccess: (transfer) => {
      void queryClient.invalidateQueries({ queryKey: ["stock-transfers"] });
      push({ variant: "success", title: "Transfer created" });
      navigate(`/app/inventory/transfers/${transfer.id}`);
    },
  });

  const ready = source && destination && source !== destination && lines.length > 0 && lines.every((l) => Number(l.quantity) > 0);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <PageHeader title="New transfer" description="Move pieces from one warehouse to another." breadcrumbs={[{ label: "Transfers", to: "/app/inventory/transfers" }, { label: "New" }]} />
      {mutation.isError && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}
      {warehouses.options.length === 1 && <Alert variant="info">You have one warehouse. Add a second one to move pieces between them.</Alert>}
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_20rem]">
        <Card>
          <CardHeader title="Pieces" />
          <CardBody>
            <PieceLines lines={lines} onChange={setLines} />
          </CardBody>
        </Card>
        <Card className="lg:sticky lg:top-6">
          <CardHeader title="From and to" />
          <CardBody className="flex flex-col gap-4">
            <Select label="From" required value={source} onChange={(e) => setFrom(e.target.value)} options={warehouses.options} />
            <Select label="To" required placeholder="Choose a warehouse" value={destination === source ? "" : destination} onChange={(e) => setDestination(e.target.value)} options={warehouses.options.filter((w) => w.value !== source)} />
            <Input label="Reference" hint="A number or a name to find it by" value={reference} onChange={(e) => setReference(e.target.value)} />
            <Textarea label="Note" value={notes} onChange={(e) => setNotes(e.target.value)} />
            <Button className="mt-1 w-full" disabled={!ready} loading={mutation.isPending} onClick={() => mutation.mutate()}>
              {count ? `Transfer ${pieces(count)}` : "Transfer"}
            </Button>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
