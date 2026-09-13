import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useSettingsSection } from "./useSettingsSection";
import type { PurchaseSettings } from "@/types/settings";

export function PurchaseSettingsPage() {
  const { isLoading, isError, draft, set, isDirty, save, isSaving } = useSettingsSection<PurchaseSettings>(
    ["settings", "purchase"],
    settingsApi.purchase.get,
    settingsApi.purchase.update,
  );

  if (isLoading || !draft) return <FullPageSpinner />;
  if (isError) return <Alert variant="danger">Couldn't load purchase settings.</Alert>;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Purchase Approval" />
        <CardBody className="flex flex-col gap-4">
          <Switch
            label="Require approval before sending a purchase order"
            checked={draft.require_purchase_approval}
            onChange={(v) => set("require_purchase_approval", v)}
          />
          <Input
            label="Approval Threshold Amount"
            type="number"
            min="0"
            disabled={!draft.require_purchase_approval}
            value={draft.approval_threshold_amount ?? ""}
            onChange={(e) => set("approval_threshold_amount", e.target.value)}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Suppliers" />
        <CardBody>
          <Switch
            label="Allow purchases without a supplier"
            checked={draft.allow_purchase_without_supplier}
            onChange={(v) => set("allow_purchase_without_supplier", v)}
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
