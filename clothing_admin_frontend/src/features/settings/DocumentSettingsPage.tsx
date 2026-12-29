import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { SaveBar } from "@/components/ui/SaveBar";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useToast } from "@/components/ui/ToastProvider";
import { friendlyErrorMessage } from "@/utils/apiError";
import type { DocumentSettings } from "@/types/settings";
import { BranchScopeSelector } from "./BranchScopeSelector";

export function DocumentSettingsPage() {
  const [branch, setBranch] = useState("");
  const [draft, setDraft] = useState<DocumentSettings | null>(null);
  const queryClient = useQueryClient();
  const { push } = useToast();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["settings", "documents", branch],
    queryFn: () => settingsApi.documents.get(branch || undefined),
  });

  useEffect(() => setDraft(data ?? null), [data]);

  const mutation = useMutation({
    mutationFn: (patch: Partial<DocumentSettings>) => settingsApi.documents.update(patch, branch || undefined),
    onSuccess: (saved) => {
      setDraft(saved);
      void queryClient.invalidateQueries({ queryKey: ["settings", "documents"] });
      push({ variant: "success", title: "Saved" });
    },
    onError: (err) => push({ variant: "error", title: "Not saved", description: friendlyErrorMessage(err) }),
  });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardBody>
          <BranchScopeSelector value={branch} onChange={setBranch} />
        </CardBody>
      </Card>

      {isLoading || !draft ? (
        <FullPageSpinner />
      ) : isError ? (
        <Alert variant="danger">This didn't load.</Alert>
      ) : (
        <>
          <Card>
            <CardHeader title="On a bill, show" description="For invoices and receipts, printed or sent." />
            <CardBody className="divide-y divide-slate-100">
              <Switch label="The customer's address" checked={draft.show_customer_address} onChange={(v) => setDraft({ ...draft, show_customer_address: v })} />
              <Switch label="VAT" checked={draft.show_tax} onChange={(v) => setDraft({ ...draft, show_tax: v })} />
              <Switch label="SKU of each piece" checked={draft.show_sku} onChange={(v) => setDraft({ ...draft, show_sku: v })} />
              <Switch label="Discounts" checked={draft.show_discount} onChange={(v) => setDraft({ ...draft, show_discount: v })} />
              <Switch label="How it was paid" checked={draft.show_payment_method} onChange={(v) => setDraft({ ...draft, show_payment_method: v })} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Your own words" />
            <CardBody className="flex flex-col gap-4">
              <Textarea label="At the bottom of an invoice" value={draft.invoice_footer_text} onChange={(e) => setDraft({ ...draft, invoice_footer_text: e.target.value })} />
              <Textarea label="Terms on an invoice" value={draft.invoice_terms_text} onChange={(e) => setDraft({ ...draft, invoice_terms_text: e.target.value })} />
              <Textarea label="At the bottom of a receipt" value={draft.receipt_footer_text} onChange={(e) => setDraft({ ...draft, receipt_footer_text: e.target.value })} />
            </CardBody>
          </Card>

          <SaveBar show={JSON.stringify(draft) !== JSON.stringify(data)} saving={mutation.isPending} onSave={() => mutation.mutate(draft)} onUndo={() => setDraft(data ?? null)} />
        </>
      )}
    </div>
  );
}
