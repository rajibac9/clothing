import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useToast } from "@/components/ui/ToastProvider";
import { friendlyErrorMessage } from "@/utils/apiError";

/** Every document type this project actually numbers through
 * apps.purchasing.services.numbering.next_document_number -- transcribed
 * from each caller's own `document_type=` argument. A prefix override
 * here is safe by construction: the underlying counter is keyed by
 * document_type, never by the prefix string, so changing a prefix can
 * never renumber or collide with an already-issued number (Development
 * Rule 78). */
const DOCUMENT_TYPES: { type: string; label: string; defaultPrefix: string }[] = [
  { type: "sales_order", label: "Sales Order", defaultPrefix: "SO" },
  { type: "sales_fulfillment", label: "Sales Fulfillment", defaultPrefix: "FUL" },
  { type: "purchase_order", label: "Purchase Order", defaultPrefix: "PO" },
  { type: "goods_receipt", label: "Goods Receipt", defaultPrefix: "GR" },
  { type: "sales_return", label: "Sales Return", defaultPrefix: "RET" },
  { type: "expense", label: "Expense", defaultPrefix: "EXP" },
  { type: "customer", label: "Customer Number", defaultPrefix: "CUS" },
  { type: "payment", label: "Payment", defaultPrefix: "PAY" },
  { type: "payment_transaction", label: "Payment Transaction", defaultPrefix: "TXN" },
  { type: "refund_transaction", label: "Refund Transaction", defaultPrefix: "REF" },
  { type: "journal_entry", label: "Journal Entry", defaultPrefix: "JE" },
  { type: "employee", label: "Employee Number", defaultPrefix: "EMP" },
  { type: "loyalty_account", label: "Loyalty Account", defaultPrefix: "LOY" },
];

export function NumberingPage() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [edits, setEdits] = useState<Record<string, string>>({});

  const { data, isLoading, isError } = useQuery({ queryKey: ["settings", "numbering"], queryFn: settingsApi.numbering.get });

  const mutation = useMutation({
    mutationFn: (payload: { document_type: string; prefix: string }) => settingsApi.numbering.update(payload),
    onSuccess: (_saved, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["settings", "numbering"] });
      setEdits((prev) => {
        const next = { ...prev };
        delete next[variables.document_type];
        return next;
      });
      push({ variant: "success", title: "Prefix updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update prefix", description: friendlyErrorMessage(err) }),
  });

  if (isLoading) return <FullPageSpinner />;
  if (isError) return <Alert variant="danger">Couldn't load numbering settings.</Alert>;

  const currentPrefix = (type: string, fallback: string) => data?.find((r) => r.document_type === type)?.prefix ?? fallback;

  return (
    <div className="flex flex-col gap-4">
      <Alert variant="info" title="Safe to change anytime">
        Changing a prefix never renumbers or collides with a document already issued -- the counter behind it is
        independent of the prefix text.
      </Alert>

      <Card>
        <CardHeader title="Document Number Prefixes" />
        <CardBody className="flex flex-col divide-y divide-slate-100">
          {DOCUMENT_TYPES.map(({ type, label, defaultPrefix }) => {
            const current = currentPrefix(type, defaultPrefix);
            const value = edits[type] ?? current;
            const dirty = value !== current;
            return (
              <div key={type} className="flex items-center justify-between gap-4 py-3">
                <span className="text-sm text-slate-700">{label}</span>
                <div className="flex items-center gap-2">
                  <Input
                    value={value}
                    maxLength={10}
                    className="w-28 uppercase"
                    onChange={(e) => setEdits((prev) => ({ ...prev, [type]: e.target.value.toUpperCase() }))}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!dirty || !value}
                    loading={mutation.isPending}
                    onClick={() => mutation.mutate({ document_type: type, prefix: value })}
                  >
                    Save
                  </Button>
                </div>
              </div>
            );
          })}
        </CardBody>
      </Card>
    </div>
  );
}
