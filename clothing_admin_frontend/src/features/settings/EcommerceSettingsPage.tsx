import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { SaveBar } from "@/components/ui/SaveBar";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Switch } from "@/components/ui/Switch";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useSettingsSection } from "./useSettingsSection";
import type { EcommerceSettings } from "@/types/settings";
import { StoresPanel } from "./StoresPanel";

export function EcommerceSettingsPage() {
  const { isLoading, isError, draft, set, isDirty, save, isSaving, undo } = useSettingsSection<EcommerceSettings>(
    ["settings", "ecommerce"],
    settingsApi.ecommerce.get,
    settingsApi.ecommerce.update,
  );

  if (isLoading || !draft) return <FullPageSpinner />;
  if (isError) return <Alert variant="danger">This didn't load.</Alert>;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Selling online" description="What happens to your products on the website." />
        <CardBody className="flex flex-col gap-4">
          <Switch label="Sell online" checked={draft.enabled} onChange={(v) => set("enabled", v)} />
          <Switch
            label="Put new products on the website at once"
            description="Otherwise you switch each one on yourself"
            checked={draft.auto_publish_products}
            onChange={(v) => set("auto_publish_products", v)}
            disabled={!draft.enabled}
          />
          <Switch
            label="Somebody approves a product before it goes online"
            checked={draft.require_publish_approval}
            onChange={(v) => set("require_publish_approval", v)}
            disabled={!draft.enabled}
          />
        </CardBody>
      </Card>

      <SaveBar show={isDirty} saving={isSaving} onSave={() => save()} onUndo={undo} />

      {draft.enabled && <StoresPanel />}
    </div>
  );
}
