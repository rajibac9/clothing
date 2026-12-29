import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { SaveBar } from "@/components/ui/SaveBar";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useTenant } from "@/app/providers/TenantProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useSettingsSection } from "./useSettingsSection";
import type { BusinessSettings } from "@/types/settings";

export function BusinessSettingsPage() {
  const { isLoading, isError, original, draft, set, isDirty, save, isSaving, undo } = useSettingsSection<BusinessSettings>(
    ["settings", "business"],
    settingsApi.business.get,
    settingsApi.business.update,
  );
  const { refresh: refreshTenant } = useTenant();
  const [confirmCurrency, setConfirmCurrency] = useState(false);

  const { data: currencies } = useQuery({ queryKey: ["settings", "currencies"], queryFn: settingsApi.currencies.list });

  if (isLoading || !draft) return <FullPageSpinner />;
  if (isError) return <Alert variant="danger">This didn't load.</Alert>;

  const onSave = async () => {
    await save();
    void refreshTenant();
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Your business" description="Shown on bills, receipts and your website." />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Registered name" hint="This can't be changed here" value={draft.name} onChange={(e) => set("name", e.target.value)} disabled />
          <Input label="Name shoppers see" value={draft.display_name} onChange={(e) => set("display_name", e.target.value)} />
          <Input label="Email for customers" type="email" value={draft.support_email} onChange={(e) => set("support_email", e.target.value)} />
          <Input label="Second phone" value={draft.alternate_phone} onChange={(e) => set("alternate_phone", e.target.value)} />
          <Input label="Facebook page" value={draft.facebook_url} onChange={(e) => set("facebook_url", e.target.value)} />
          <Input label="Instagram page" value={draft.instagram_url} onChange={(e) => set("instagram_url", e.target.value)} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Currency" description="What your prices, bills and reports are in." />
        <CardBody className="flex flex-col gap-4">
          <Can
            code={PERMISSIONS.setting.manage}
            fallback={
              <Alert variant="info">
                It is <strong>{draft.currency}</strong>. Only the owner of the shop can change it.
              </Alert>
            }
          >
            <Select
              label="Currency"
              value={draft.currency}
              onChange={(e) => set("currency", e.target.value)}
              options={(currencies ?? []).map((c) => ({ value: c.code, label: `${c.code} - ${c.name}` }))}
            />
            <p className="text-[13px] text-slate-500">It can only be changed before the first sale or purchase.</p>
          </Can>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Dates and numbers" />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select
            label="Dates"
            value={draft.date_format ?? ""}
            onChange={(e) => set("date_format", e.target.value)}
            options={[
              { value: "YYYY-MM-DD", label: "YYYY-MM-DD" },
              { value: "DD/MM/YYYY", label: "DD/MM/YYYY" },
              { value: "MM/DD/YYYY", label: "MM/DD/YYYY" },
            ]}
          />
          <Select
            label="Time"
            value={draft.time_format ?? ""}
            onChange={(e) => set("time_format", e.target.value)}
            options={[
              { value: "24h", label: "24-hour" },
              { value: "12h", label: "12-hour (AM/PM)" },
            ]}
          />
          <Select
            label="Numbers"
            value={draft.number_format ?? ""}
            onChange={(e) => set("number_format", e.target.value)}
            options={[
              { value: "1,234.56", label: "1,234.56" },
              { value: "1.234,56", label: "1.234,56" },
              { value: "1 234.56", label: "1 234.56" },
            ]}
          />
        </CardBody>
      </Card>

      <SaveBar show={isDirty} saving={isSaving} onSave={() => (original && draft.currency !== original.currency ? setConfirmCurrency(true) : void onSave())} onUndo={undo} />

      {confirmCurrency && (
        <ConfirmCurrencyChange
          onConfirm={() => {
            setConfirmCurrency(false);
            void onSave();
          }}
          onCancel={() => setConfirmCurrency(false)}
        />
      )}
    </div>
  );
}

function ConfirmCurrencyChange({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <Alert variant="warning" title="Change the currency of the whole shop?">
      <div className="mt-2 flex gap-2">
        <Button size="sm" onClick={onConfirm}>
          Yes, change it
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel}>
          No
        </Button>
      </div>
    </Alert>
  );
}
