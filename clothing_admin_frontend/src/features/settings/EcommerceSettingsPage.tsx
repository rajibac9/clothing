import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Switch } from "@/components/ui/Switch";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useSettingsSection } from "./useSettingsSection";
import type { EcommerceSettings } from "@/types/settings";
import { StoresPanel } from "./StoresPanel";

export function EcommerceSettingsPage() {
  const { isLoading, isError, draft, set, isDirty, save, isSaving } = useSettingsSection<EcommerceSettings>(
    ["settings", "ecommerce"],
    settingsApi.ecommerce.get,
    settingsApi.ecommerce.update,
  );

  if (isLoading || !draft) return <FullPageSpinner />;
  if (isError) return <Alert variant="danger">Couldn't load e-commerce settings.</Alert>;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="E-commerce" description="Connect and manage your online storefronts." />
        <CardBody className="flex flex-col gap-4">
          <Switch label="Enable e-commerce for this business" checked={draft.enabled} onChange={(v) => set("enabled", v)} />
          <Switch
            label="Auto-publish new products"
            description="New products become visible on connected stores immediately"
            checked={draft.auto_publish_products}
            onChange={(v) => set("auto_publish_products", v)}
            disabled={!draft.enabled}
          />
          <Switch
            label="Require approval before publishing"
            checked={draft.require_publish_approval}
            onChange={(v) => set("require_publish_approval", v)}
            disabled={!draft.enabled}
          />
        </CardBody>
      </Card>

      <div className="flex justify-end">
        <Button disabled={!isDirty} loading={isSaving} onClick={() => save()}>
          Save Changes
        </Button>
      </div>

      {draft.enabled && <StoresPanel />}
    </div>
  );
}
