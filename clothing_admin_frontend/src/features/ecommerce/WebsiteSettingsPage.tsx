import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, ExternalLink } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { websiteApi } from "@/api/services/website";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Card, CardHeader } from "@/components/ui/Card";
import { SaveBar } from "@/components/ui/SaveBar";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { useWebsite } from "@/hooks/useWebsite";
import { useCan } from "@/permissions/useCan";
import type { WebsiteSettings } from "@/types/website";
import { friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { ContactTab } from "./website/ContactTab";
import { DeliveryTab } from "./website/DeliveryTab";
import { LookTab } from "./website/LookTab";
import { PaymentTab } from "./website/PaymentTab";
import { ProductsTab } from "./website/ProductsTab";
import { ShopsTab } from "./website/ShopsTab";
import { changesOf, errorLines, tabOfError, toDraft, type WebsiteDraft, type WebsiteTab } from "./websiteDraft";

const KEY = ["settings", "website"];
const TABS: { key: WebsiteTab; label: string }[] = [
  { key: "look", label: "Look" },
  { key: "hours", label: "Shops and hours" },
  { key: "delivery", label: "Delivery" },
  { key: "payment", label: "Payment" },
  { key: "contact", label: "Contact and returns" },
  { key: "products", label: "Products" },
];
/** Where the server's list of what is missing is put right. */
const FIXED_AT: Record<string, string> = { style: "?tab=look", contact: "?tab=contact", hours: "?tab=hours", delivery: "?tab=delivery", products: "?tab=products", store: "/app/settings/ecommerce" };

export function WebsiteSettingsPage() {
  const { data, isError } = useQuery({ queryKey: KEY, queryFn: websiteApi.get });
  if (isError) return <Alert variant="danger">Couldn't load the website settings.</Alert>;
  if (!data) return <FullPageSpinner />;
  return <WebsiteForm saved={data} />;
}

function WebsiteForm({ saved }: { saved: WebsiteSettings }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [chosen, open] = useUrlState("tab", "look", "list");
  const { push } = useToast();
  const canEdit = useCan().can(PERMISSIONS.setting.update);
  const website = useWebsite();
  const [draft, setDraft] = useState<WebsiteDraft>(() => toDraft(saved));
  const set = <K extends keyof WebsiteDraft>(key: K, value: WebsiteDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const tab = TABS.find((t) => t.key === chosen)?.key ?? "look";

  const changes = changesOf(draft, saved);
  const save = useMutation({
    mutationFn: () => websiteApi.update(changes),
    onSuccess: (fresh) => {
      queryClient.setQueryData(KEY, fresh);
      setDraft(toDraft(fresh));
      push({ variant: "success", title: "Saved. The website updates in a few seconds." });
    },
    onError: (err) => {
      const wrong = tabOfError(err);
      if (wrong) open(wrong);
      push({ variant: "error", title: "Couldn't save", description: friendlyErrorMessage(err) });
    },
  });
  const mistakes = save.isError ? errorLines(save.error) : [];
  const undo = () => {
    save.reset();
    setDraft(toDraft(saved));
  };
  const tabProps = { saved, draft, set };

  return (
    <fieldset disabled={!canEdit || save.isPending} className="flex min-w-0 flex-col gap-4">
      <PageHeader
        title="Website"
        description={saved.problems.length ? undefined : "Open. Shoppers can order."}
        action={
          website && (
            <a href={`https://${website.domain}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-surface px-3.5 text-sm font-medium text-slate-800 hover:bg-slate-50">
              {website.domain} <ExternalLink aria-hidden className="h-4 w-4 text-slate-500" />
            </a>
          )
        }
      />

      {saved.problems.length > 0 && (
        <Card>
          <CardHeader title="Before shoppers can order" />
          <ul className="divide-y divide-slate-100 pb-1.5">
            {saved.problems.map((p) => (
              <li key={p.message}>
                <button type="button" onClick={() => navigate(FIXED_AT[p.section] ?? "?tab=look")} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-slate-800 hover:bg-slate-50 sm:px-5">
                  <span aria-hidden className="h-4 w-4 shrink-0 rounded-full border-[1.5px] border-slate-400" />
                  <span className="flex-1">{p.message}</span>
                  <ChevronRight aria-hidden className="h-4 w-4 text-slate-400" />
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Tabs items={TABS} active={tab} onChange={open} />

      {mistakes.length > 0 && (
        <Alert variant="danger" title="Please fix these, then save again">
          <ul className="mt-1 list-disc pl-4">
            {mistakes.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </Alert>
      )}

      <div role="tabpanel" aria-label={TABS.find((t) => t.key === tab)?.label} className={cn("flex w-full flex-col gap-4", tab !== "products" && (tab === "look" ? "max-w-6xl" : "max-w-4xl"))}>
        {tab === "look" && <LookTab {...tabProps} />}
        {tab === "hours" && <ShopsTab {...tabProps} />}
        {tab === "delivery" && <DeliveryTab {...tabProps} />}
        {tab === "payment" && <PaymentTab {...tabProps} />}
        {tab === "contact" && <ContactTab {...tabProps} />}
        {tab === "products" && <ProductsTab saved={saved} />}
        <SaveBar show={Object.keys(changes).length > 0} saving={save.isPending} onSave={() => save.mutate()} onUndo={undo} />
      </div>
    </fieldset>
  );
}
