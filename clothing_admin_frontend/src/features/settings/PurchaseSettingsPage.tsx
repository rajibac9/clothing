import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { SaveBar } from "@/components/ui/SaveBar";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useSettingsSection } from "./useSettingsSection";
import type { PurchaseSettings } from "@/types/settings";

export function PurchaseSettingsPage() {
  const { isLoading, isError, draft, set, isDirty, save, isSaving, undo } = useSettingsSection<PurchaseSettings>(
    ["settings", "purchase"],
    settingsApi.purchase.get,
    settingsApi.purchase.update,
  );

  if (isLoading || !draft) return <FullPageSpinner />;
  if (isError) return <Alert variant="danger">This didn't load.</Alert>;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Who has to agree" />
        <CardBody className="flex flex-col gap-4">
          <Switch
            label="Somebody approves a purchase before it is sent"
            checked={draft.require_purchase_approval}
            onChange={(v) => set("require_purchase_approval", v)}
          />
          <Input
            label="Only from this amount up"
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
            label="Allow buying without naming a supplier"
            checked={draft.allow_purchase_without_supplier}
            onChange={(v) => set("allow_purchase_without_supplier", v)}
          />
        </CardBody>
      </Card>

      <SaveBar show={isDirty} saving={isSaving} onSave={() => save()} onUndo={undo} />
    </div>
  );
}
