import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { settingsApi } from "@/api/services/settings";
import { warehousesApi } from "@/api/services/org";
import { Alert } from "@/components/ui/Alert";
import { SaveBar } from "@/components/ui/SaveBar";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useToast } from "@/components/ui/ToastProvider";
import { friendlyErrorMessage } from "@/utils/apiError";
import type { POSSettings } from "@/types/settings";
import { BranchScopeSelector } from "./BranchScopeSelector";

export function POSSettingsPage() {
  const [branch, setBranch] = useState("");
  const [draft, setDraft] = useState<POSSettings | null>(null);
  const queryClient = useQueryClient();
  const { push } = useToast();

  const { data: warehouses } = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list({ page_size: 100 }) });

  const { data, isLoading, isError } = useQuery({
    queryKey: ["settings", "pos", branch],
    queryFn: () => settingsApi.pos.get(branch || undefined),
  });

  useEffect(() => setDraft(data ?? null), [data]);

  const mutation = useMutation({
    mutationFn: (patch: Partial<POSSettings>) => settingsApi.pos.update(patch, branch || undefined),
    onSuccess: (saved) => {
      setDraft(saved);
      void queryClient.invalidateQueries({ queryKey: ["settings", "pos"] });
      push({ variant: "success", title: "Saved" });
    },
    onError: (err) => push({ variant: "error", title: "Not saved", description: friendlyErrorMessage(err) }),
  });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardBody>
          <BranchScopeSelector value={branch} onChange={setBranch} />
          {branch && (
            <p className="mt-2 text-xs text-slate-500">
              These are for this branch only. The other branches keep what is set for all.
            </p>
          )}
        </CardBody>
      </Card>

      {isLoading || !draft ? (
        <FullPageSpinner />
      ) : isError ? (
        <Alert variant="danger">This didn't load.</Alert>
      ) : (
        <>
          <Card>
            <CardHeader title="The counter" />
            <CardBody className="flex flex-col gap-4">
              <Select
                label="It sells from"
                placeholder="Asked each time"
                value={draft.default_warehouse_id ?? ""}
                onChange={(e) => setDraft({ ...draft, default_warehouse_id: e.target.value || null })}
                options={(warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }))}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="At the counter" />
            <CardBody className="divide-y divide-slate-100">
              <Switch label="Print the receipt after each sale" checked={draft.auto_print_receipt} onChange={(v) => setDraft({ ...draft, auto_print_receipt: v })} />
              <Switch label="Ask who the customer is" checked={draft.ask_customer} onChange={(v) => setDraft({ ...draft, ask_customer: v })} />
              <Switch label="A sale can wait while you serve somebody else" checked={draft.allow_hold_sale} onChange={(v) => setDraft({ ...draft, allow_hold_sale: v })} />
              <Switch label="Discounts can be given" checked={draft.allow_discount} onChange={(v) => setDraft({ ...draft, allow_discount: v })} />
              <Switch label="Returns can be taken" checked={draft.allow_return} onChange={(v) => setDraft({ ...draft, allow_return: v })} />
            </CardBody>
          </Card>

          <SaveBar show={JSON.stringify(draft) !== JSON.stringify(data)} saving={mutation.isPending} onSave={() => mutation.mutate(draft)} onUndo={() => setDraft(data ?? null)} />
        </>
      )}
    </div>
  );
}
