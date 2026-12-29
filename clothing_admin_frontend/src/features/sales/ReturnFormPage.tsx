import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { returnReasonsApi, returnsApi } from "@/api/services/returns";
import { salesApi } from "@/api/services/sales";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import { PieceName } from "@/components/patterns/PieceName";
import { PageHeader } from "@/components/layout/PageHeader";
import { SalesOrderPicker } from "@/components/patterns/SalesOrderPicker";
import { useToast } from "@/components/ui/ToastProvider";
import { friendlyErrorMessage } from "@/utils/apiError";
import type { SalesReturnLineInput } from "@/types/returns";
import { formatNumber } from "@/utils/format";

/** Only orders that have actually shipped something are worth returning
 * against -- mirrors ReturnStatus's own "a return is a physical goods
 * movement" premise (docs/notifications precedent for reusing a single
 * status vocabulary rather than re-deriving one here). */
const RETURNABLE_STATUSES = ["confirmed", "processing", "partially_fulfilled", "fulfilled", "closed"];

export function ReturnFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [searchParams] = useSearchParams();
  const preselectedOrderId = searchParams.get("sales_order_id");

  const [order, setOrder] = useState<{ id: string; label: string } | null>(preselectedOrderId ? { id: preselectedOrderId, label: "Loading..." } : null);
  const [notes, setNotes] = useState("");
  const [lineInputs, setLineInputs] = useState<Record<number, { quantity: string; reasonId: string; restockable: boolean }>>({});

  const { data: fullOrder, isLoading: orderLoading } = useQuery({
    queryKey: ["sales-orders", order?.id],
    queryFn: () => salesApi.get(order!.id),
    enabled: !!order,
  });
  const { data: reasons } = useQuery({ queryKey: ["return-reasons"], queryFn: () => returnReasonsApi.list({ page_size: 100 }) });

  // Once the preselected order's own record loads, swap the picker's
  // placeholder "Loading..." label for its real order number.
  useEffect(() => {
    if (fullOrder && order && order.label === "Loading...") {
      setOrder({ id: fullOrder.id, label: `${fullOrder.order_number}, ${fullOrder.customer_name_snapshot || "Walk-in"}` });
    }
  }, [fullOrder, order]);

  const reasonOptions = (reasons?.results ?? []).filter((r) => r.is_active).map((r) => ({ value: r.id, label: r.name }));

  const mutation = useMutation({
    mutationFn: () => {
      const lines: SalesReturnLineInput[] = Object.entries(lineInputs)
        .filter(([, v]) => Number(v.quantity) > 0 && v.reasonId)
        .map(([lineId, v]) => ({
          sales_order_line_id: Number(lineId),
          reason_id: v.reasonId,
          quantity: v.quantity,
          is_restockable: v.restockable,
        }));
      return returnsApi.create({ sales_order_id: order!.id, notes, lines });
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["sales-returns"] });
      push({ variant: "success", title: "Return created", description: created.return_number });
      navigate(`/app/sales/returns/${created.id}`);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create return", description: friendlyErrorMessage(err) }),
  });

  const canSubmit = !!order && Object.values(lineInputs).some((v) => Number(v.quantity) > 0 && v.reasonId);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader title="New return" description="Pieces a customer sends or brings back." breadcrumbs={[{ label: "Returns", to: "/app/sales/returns" }, { label: "New" }]} />

      {mutation.isError && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

      <Card>
        <CardHeader title="Order" />
        <CardBody className="flex flex-col gap-4">
          <SalesOrderPicker value={order} onChange={setOrder} statusIn={RETURNABLE_STATUSES} />
          {order && orderLoading && <p className="text-sm text-slate-500">Looking...</p>}
        </CardBody>
      </Card>

      {fullOrder && (
        <Card>
          <CardHeader title="What comes back?" description="Say how many of each piece, and why." />
          <CardBody>
            <ul className="divide-y divide-slate-100">
              {fullOrder.lines.map((l) => {
                const state = lineInputs[l.id] ?? { quantity: "", reasonId: "", restockable: true };
                const set = (part: Partial<typeof state>) => setLineInputs((prev) => ({ ...prev, [l.id]: { ...state, ...part } }));
                const coming = Number(state.quantity) > 0;
                const name = [l.product_name, l.options].filter(Boolean).join(", ");
                return (
                  <li key={l.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-4">
                      <PieceName name={l.product_name} options={l.options} sku={l.sku_snapshot} image={l.image_url} />
                      <label className="flex items-center gap-2 text-sm whitespace-nowrap text-slate-600">
                        <input type="number" min="0" max={l.quantity} step="1" placeholder="0" aria-label={`How many of ${name} come back`} className="h-10 w-16 px-2 text-center" value={state.quantity} onChange={(e) => set({ quantity: e.target.value })} />
                        of {formatNumber(l.quantity)}
                      </label>
                    </div>
                    {coming && (
                      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3 sm:pl-13">
                        <select aria-label={`Why ${name} comes back`} className="h-10 w-56 px-3" value={state.reasonId} onChange={(e) => set({ reasonId: e.target.value })}>
                          <option value="">Why does it come back?</option>
                          {reasonOptions.map((r) => (
                            <option key={r.value} value={r.value}>{r.label}</option>
                          ))}
                        </select>
                        <label className="flex items-center gap-2 text-sm text-slate-700">
                          <input type="checkbox" checked={state.restockable} onChange={(e) => set({ restockable: e.target.checked })} />
                          Good enough to sell again
                        </label>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Note" />
        <CardBody>
          <Textarea aria-label="Note" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </CardBody>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => navigate(-1)}>
          Cancel
        </Button>
        <Button disabled={!canSubmit} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          Create return
        </Button>
      </div>
    </div>
  );
}
