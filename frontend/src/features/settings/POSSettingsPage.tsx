import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { settingsApi } from "@/api/services/settings";
import { warehousesApi } from "@/api/services/org";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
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
      push({ variant: "success", title: "POS settings saved" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't save", description: friendlyErrorMessage(err) }),
  });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardBody>
          <BranchScopeSelector value={branch} onChange={setBranch} />
          {branch && (
            <p className="mt-2 text-xs text-slate-500">
              You're editing this branch's own override. Clearing every field back to the business default isn't
              exposed here yet -- ask an administrator if you need to remove an override entirely.
            </p>
          )}
        </CardBody>
      </Card>

      {isLoading || !draft ? (
        <FullPageSpinner />
      ) : isError ? (
        <Alert variant="danger">Couldn't load POS settings.</Alert>
      ) : (
        <>
          <Card>
            <CardHeader title="Defaults" />
            <CardBody className="flex flex-col gap-4">
              <Select
                label="Default Warehouse"
                placeholder="None"
                value={draft.default_warehouse_id ?? ""}
                onChange={(e) => setDraft({ ...draft, default_warehouse_id: e.target.value || null })}
                options={(warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }))}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Behavior" />
            <CardBody className="divide-y divide-slate-100">
              <Switch label="Auto-print receipt after sale" checked={draft.auto_print_receipt} onChange={(v) => setDraft({ ...draft, auto_print_receipt: v })} />
              <Switch label="Ask for customer on every sale" checked={draft.ask_customer} onChange={(v) => setDraft({ ...draft, ask_customer: v })} />
              <Switch label="Allow holding a sale" checked={draft.allow_hold_sale} onChange={(v) => setDraft({ ...draft, allow_hold_sale: v })} />
              <Switch label="Allow discounts at POS" checked={draft.allow_discount} onChange={(v) => setDraft({ ...draft, allow_discount: v })} />
              <Switch label="Allow returns at POS" checked={draft.allow_return} onChange={(v) => setDraft({ ...draft, allow_return: v })} />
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
