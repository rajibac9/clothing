import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { productsApi } from "@/api/services/products";
import { websiteApi } from "@/api/services/website";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";
import type { Product } from "@/types/products";
import { friendlyErrorMessage } from "@/utils/apiError";
import { KINDS, readWebsiteNotes, writeWebsiteNotes } from "./productWebsite";

/** What the website says about this product, beside what the product form already holds. */
export function ProductWebsiteTab({ product }: { product: Product }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const canEdit = can(PERMISSIONS.product.update);
  const saved = readWebsiteNotes(product.metadata);
  const [draft, setDraft] = useState(saved);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  const { data: website } = useQuery({ queryKey: ["settings", "website"], queryFn: websiteApi.get, enabled: can(PERMISSIONS.setting.view) });
  const hidden = website?.hidden.find((h) => h.slug === product.slug);

  const save = useMutation({
    mutationFn: () => productsApi.update(product.id, { metadata: writeWebsiteNotes(product.metadata, draft) }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      void queryClient.invalidateQueries({ queryKey: ["settings", "website"] });
      push({ variant: "success", title: "Saved. The website updates in a few seconds." });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't save", description: friendlyErrorMessage(err) }),
  });

  return (
    <Card>
      <CardHeader
        title="On the website"
        description="Its name, price, sizes, photos and description come from the other tabs."
        action={
          canEdit && (
            <Button disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>
              Save
            </Button>
          )
        }
      />
      <CardBody>
        <fieldset disabled={!canEdit} className="flex min-w-0 flex-col gap-4">
          <Switch label="Show on the website" checked={draft.shown} onChange={(shown) => setDraft({ ...draft, shown })} disabled={!canEdit} />
          {saved.shown && hidden && <Alert variant="warning" title="Not on the website yet">{hidden.reason}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Name in Nepali" lang="ne" maxLength={120} value={draft.nameNe} onChange={(e) => setDraft({ ...draft, nameNe: e.target.value })} />
            <Select
              label="What is it?"
              placeholder="Work it out from the name"
              hint="Decides which rail it hangs on, or whether it stands."
              options={KINDS}
              value={draft.kind}
              onChange={(e) => setDraft({ ...draft, kind: e.target.value })}
            />
            <Textarea label="One line beside the photo" maxLength={600} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
            <Textarea label="How to wash and care for it" maxLength={600} value={draft.care} onChange={(e) => setDraft({ ...draft, care: e.target.value })} />
          </div>
        </fieldset>
      </CardBody>
    </Card>
  );
}
