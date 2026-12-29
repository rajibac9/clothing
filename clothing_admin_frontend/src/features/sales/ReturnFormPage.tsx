import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { returnReasonsApi, returnsApi } from "@/api/services/returns";
import { salesApi } from "@/api/services/sales";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";
import { SalesOrderPicker } from "@/components/patterns/SalesOrderPicker";
import { useToast } from "@/components/ui/ToastProvider";
import { friendlyErrorMessage } from "@/utils/apiError";
import type { SalesReturnLineInput } from "@/types/returns";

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
      setOrder({ id: fullOrder.id, label: `${fullOrder.order_number} — ${fullOrder.customer_name_snapshot || "Walk-in"}` });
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
      <PageHeader title="New Return" breadcrumbs={[{ label: "Returns", to: "/app/sales/returns" }, { label: "New" }]} />

      {mutation.isError && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

      <Card>
        <CardHeader title="Order" />
        <CardBody className="flex flex-col gap-4">
          <SalesOrderPicker value={order} onChange={setOrder} statusIn={RETURNABLE_STATUSES} />
          {order && orderLoading && <p className="text-sm text-slate-500">Loading order lines...</p>}
        </CardBody>
      </Card>

      {fullOrder && (
        <Card>
          <CardHeader title="Lines to Return" description="Enter a quantity and reason for each product being returned." />
          <CardBody>
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-1.5">Product</th>
                  <th className="py-1.5">Sold Qty</th>
                  <th className="py-1.5">Return Qty</th>
                  <th className="py-1.5">Reason</th>
                  <th className="py-1.5">Restock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fullOrder.lines.map((l) => {
                  const state = lineInputs[l.id] ?? { quantity: "", reasonId: "", restockable: true };
                  return (
                    <tr key={l.id}>
                      <td className="py-1.5">{l.product_name}</td>
                      <td className="py-1.5">{l.quantity}</td>
                      <td className="py-1.5">
                        <input
                          type="number"
                          min="0"
                          max={l.quantity}
                          step="0.01"
                          className="h-9 w-20 rounded-lg border border-slate-300 px-2 text-sm"
                          value={state.quantity}
                          onChange={(e) => setLineInputs((prev) => ({ ...prev, [l.id]: { ...state, quantity: e.target.value } }))}
                        />
                      </td>
                      <td className="py-1.5">
                        <select
                          className="h-9 w-40 rounded-lg border border-slate-300 px-2 text-sm"
                          value={state.reasonId}
                          onChange={(e) => setLineInputs((prev) => ({ ...prev, [l.id]: { ...state, reasonId: e.target.value } }))}
                        >
                          <option value="">Select reason</option>
                          {reasonOptions.map((r) => (
                            <option key={r.value} value={r.value}>{r.label}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1.5">
                        <input
                          type="checkbox"
                          checked={state.restockable}
                          onChange={(e) => setLineInputs((prev) => ({ ...prev, [l.id]: { ...state, restockable: e.target.checked } }))}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Notes" />
        <CardBody>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
        </CardBody>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => navigate(-1)}>
          Cancel
        </Button>
        <Button disabled={!canSubmit} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          Create Return
        </Button>
      </div>
    </div>
  );
}
