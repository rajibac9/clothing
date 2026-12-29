import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { SaveBar } from "@/components/ui/SaveBar";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useSettingsSection } from "./useSettingsSection";
import type { SalesSettings } from "@/types/settings";

export function SalesSettingsPage() {
  const { isLoading, isError, draft, set, isDirty, save, isSaving, undo } = useSettingsSection<SalesSettings>(
    ["settings", "sales"],
    settingsApi.sales.get,
    settingsApi.sales.update,
  );

  if (isLoading || !draft) return <FullPageSpinner />;
  if (isError) return <Alert variant="danger">This didn't load.</Alert>;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Before an order can be saved" />
        <CardBody className="divide-y divide-slate-100">
          <Switch label="It must have a customer" checked={draft.require_customer} onChange={(v) => set("require_customer", v)} />
          <Switch label="It must say who sold it" checked={draft.require_salesperson} onChange={(v) => set("require_salesperson", v)} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Discounts" description="What the people who sell may give." />
        <CardBody className="flex flex-col gap-4">
          <Switch label="A discount on one piece" checked={draft.allow_line_discount} onChange={(v) => set("allow_line_discount", v)} />
          <Switch label="A discount on the whole order" checked={draft.allow_order_discount} onChange={(v) => set("allow_order_discount", v)} />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Most that may be taken off (%)"
              type="number"
              min="0"
              max="100"
              value={draft.max_discount_percent ?? ""}
              onChange={(e) => set("max_discount_percent", e.target.value)}
            />
            <Input
              label="Large discount from (%)"
              type="number"
              min="0"
              max="100"
              hint="Only noted for now, it stops nobody"
              value={draft.discount_approval_threshold_percent ?? ""}
              onChange={(e) => set("discount_approval_threshold_percent", e.target.value)}
            />
          </div>
        </CardBody>
      </Card>

      <SaveBar show={isDirty} saving={isSaving} onSave={() => save()} onUndo={undo} />
    </div>
  );
}
