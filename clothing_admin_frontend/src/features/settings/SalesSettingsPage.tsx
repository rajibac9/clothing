import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useSettingsSection } from "./useSettingsSection";
import type { SalesSettings } from "@/types/settings";

export function SalesSettingsPage() {
  const { isLoading, isError, draft, set, isDirty, save, isSaving } = useSettingsSection<SalesSettings>(
    ["settings", "sales"],
    settingsApi.sales.get,
    settingsApi.sales.update,
  );

  if (isLoading || !draft) return <FullPageSpinner />;
  if (isError) return <Alert variant="danger">Couldn't load sales settings.</Alert>;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Order Requirements" />
        <CardBody className="divide-y divide-slate-100">
          <Switch label="Require a customer on every sale" checked={draft.require_customer} onChange={(v) => set("require_customer", v)} />
          <Switch label="Require a salesperson on every sale" checked={draft.require_salesperson} onChange={(v) => set("require_salesperson", v)} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Discounts" />
        <CardBody className="flex flex-col gap-4">
          <Switch label="Allow line-item discounts" checked={draft.allow_line_discount} onChange={(v) => set("allow_line_discount", v)} />
          <Switch label="Allow order-level discounts" checked={draft.allow_order_discount} onChange={(v) => set("allow_order_discount", v)} />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Max Discount %"
              type="number"
              min="0"
              max="100"
              value={draft.max_discount_percent ?? ""}
              onChange={(e) => set("max_discount_percent", e.target.value)}
            />
            <Input
              label="Approval Threshold %"
              type="number"
              min="0"
              max="100"
              hint="Stored for reference -- no approval workflow exists yet to enforce it"
              value={draft.discount_approval_threshold_percent ?? ""}
              onChange={(e) => set("discount_approval_threshold_percent", e.target.value)}
            />
          </div>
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
