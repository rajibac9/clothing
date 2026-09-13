import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useSettingsSection } from "./useSettingsSection";
import type { TaxSettings } from "@/types/settings";

export function TaxSettingsPage() {
  const { isLoading, isError, draft, set, isDirty, save, isSaving } = useSettingsSection<TaxSettings>(
    ["settings", "tax"],
    settingsApi.tax.get,
    settingsApi.tax.update,
  );

  if (isLoading || !draft) return <FullPageSpinner />;
  if (isError) return <Alert variant="danger">Couldn't load tax settings.</Alert>;

  return (
    <div className="flex flex-col gap-4">
      <Alert variant="info" title="No tax-rate engine yet">
        This project doesn't calculate tax automatically -- these are display and behavior preferences only. Tax
        amounts on sales/purchases are entered directly on each order.
      </Alert>

      <Card>
        <CardHeader title="Tax" />
        <CardBody className="flex flex-col gap-4">
          <Switch label="Enable tax on this business" checked={draft.tax_enabled} onChange={(v) => set("tax_enabled", v)} />
          <Switch
            label="Prices already include tax"
            description="Purely a display preference -- never changes a stored amount."
            checked={draft.prices_include_tax}
            onChange={(v) => set("prices_include_tax", v)}
            disabled={!draft.tax_enabled}
          />
          <Select
            label="Tax Display on Invoice"
            disabled={!draft.tax_enabled}
            value={draft.tax_display_mode}
            onChange={(e) => set("tax_display_mode", e.target.value)}
            options={[
              { value: "before_price", label: "Before price" },
              { value: "included", label: "Included in price" },
              { value: "separate_on_invoice", label: "Separate line on invoice" },
            ]}
          />
        </CardBody>
      </Card>

      <div className="flex justify-end">
        <Button disabled={!isDirty} loading={isSaving} onClick={() => save()}>
          Save Changes
        </Button>
      </div>
    </div>
  );
}
