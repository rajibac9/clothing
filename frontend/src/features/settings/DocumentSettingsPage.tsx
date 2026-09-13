import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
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
      push({ variant: "success", title: "Document settings saved" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't save", description: friendlyErrorMessage(err) }),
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
        <Alert variant="danger">Couldn't load document settings.</Alert>
      ) : (
        <>
          <Card>
            <CardHeader title="Invoice & Receipt Contents" description="What appears on generated invoices and receipts." />
            <CardBody className="divide-y divide-slate-100">
              <Switch label="Show customer address" checked={draft.show_customer_address} onChange={(v) => setDraft({ ...draft, show_customer_address: v })} />
              <Switch label="Show tax" checked={draft.show_tax} onChange={(v) => setDraft({ ...draft, show_tax: v })} />
              <Switch label="Show SKU" checked={draft.show_sku} onChange={(v) => setDraft({ ...draft, show_sku: v })} />
              <Switch label="Show discount" checked={draft.show_discount} onChange={(v) => setDraft({ ...draft, show_discount: v })} />
              <Switch label="Show payment method" checked={draft.show_payment_method} onChange={(v) => setDraft({ ...draft, show_payment_method: v })} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Custom Text" />
            <CardBody className="flex flex-col gap-4">
              <Textarea label="Invoice Footer Text" value={draft.invoice_footer_text} onChange={(e) => setDraft({ ...draft, invoice_footer_text: e.target.value })} />
              <Textarea label="Invoice Terms Text" value={draft.invoice_terms_text} onChange={(e) => setDraft({ ...draft, invoice_terms_text: e.target.value })} />
              <Textarea label="Receipt Footer Text" value={draft.receipt_footer_text} onChange={(e) => setDraft({ ...draft, receipt_footer_text: e.target.value })} />
            </CardBody>
          </Card>

          <div className="flex justify-end">
            <Button loading={mutation.isPending} onClick={() => mutation.mutate(draft)}>
              Save Changes
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
