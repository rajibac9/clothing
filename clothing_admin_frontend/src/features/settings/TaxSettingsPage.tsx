import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { SaveBar } from "@/components/ui/SaveBar";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useSettingsSection } from "./useSettingsSection";
import type { TaxSettings } from "@/types/settings";

export function TaxSettingsPage() {
  const { isLoading, isError, draft, set, isDirty, save, isSaving, undo } = useSettingsSection<TaxSettings>(
    ["settings", "tax"],
    settingsApi.tax.get,
    settingsApi.tax.update,
  );

  if (isLoading || !draft) return <FullPageSpinner />;
  if (isError) return <Alert variant="danger">This didn't load.</Alert>;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="VAT" description="How VAT is shown. It never changes a price you already typed." />
        <CardBody className="flex flex-col gap-4">
          <Switch label="This shop charges VAT" checked={draft.tax_enabled} onChange={(v) => set("tax_enabled", v)} />
          <Switch
            label="Prices already include VAT"
            description="A shopper pays exactly the price on the label"
            checked={draft.prices_include_tax}
            onChange={(v) => set("prices_include_tax", v)}
            disabled={!draft.tax_enabled}
          />
          <Select
            label="On a bill, VAT is"
            disabled={!draft.tax_enabled}
            value={draft.tax_display_mode}
            onChange={(e) => set("tax_display_mode", e.target.value)}
            options={[
              { value: "before_price", label: "Added after the price" },
              { value: "included", label: "Inside the price" },
              { value: "separate_on_invoice", label: "On a line of its own" },
            ]}
          />
        </CardBody>
      </Card>

      <SaveBar show={isDirty} saving={isSaving} onSave={() => save()} onUndo={undo} />
    </div>
  );
}
