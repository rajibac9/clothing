import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useTenant } from "@/app/providers/TenantProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useSettingsSection } from "./useSettingsSection";
import type { BusinessSettings } from "@/types/settings";

export function BusinessSettingsPage() {
  const { isLoading, isError, original, draft, set, isDirty, save, isSaving } = useSettingsSection<BusinessSettings>(
    ["settings", "business"],
    settingsApi.business.get,
    settingsApi.business.update,
  );
  const { refresh: refreshTenant } = useTenant();
  const [confirmCurrency, setConfirmCurrency] = useState(false);

  const { data: currencies } = useQuery({ queryKey: ["settings", "currencies"], queryFn: settingsApi.currencies.list });

  if (isLoading || !draft) return <FullPageSpinner />;
  if (isError) return <Alert variant="danger">Couldn't load business settings.</Alert>;

  const onSave = async () => {
    await save();
    void refreshTenant();
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Business Profile" description="Shown on invoices, receipts, and your storefronts." />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Business Name" value={draft.name} onChange={(e) => set("name", e.target.value)} disabled />
          <Input label="Display Name" value={draft.display_name} onChange={(e) => set("display_name", e.target.value)} />
          <Input label="Support Email" type="email" value={draft.support_email} onChange={(e) => set("support_email", e.target.value)} />
          <Input label="Alternate Phone" value={draft.alternate_phone} onChange={(e) => set("alternate_phone", e.target.value)} />
          <Input label="Facebook URL" value={draft.facebook_url} onChange={(e) => set("facebook_url", e.target.value)} />
          <Input label="Instagram URL" value={draft.instagram_url} onChange={(e) => set("instagram_url", e.target.value)} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Currency" description="The base currency your accounting and reports are recorded in." />
        <CardBody className="flex flex-col gap-4">
          <Can
            code={PERMISSIONS.setting.manage}
            fallback={
              <Alert variant="info">
                Current currency: <strong>{draft.currency}</strong>. Only a Store Owner can change the base currency.
              </Alert>
            }
          >
            <Select
              label="Base Currency"
              value={draft.currency}
              onChange={(e) => set("currency", e.target.value)}
              options={(currencies ?? []).map((c) => ({ value: c.code, label: `${c.code} - ${c.name}` }))}
            />
            {draft.currency !== undefined && (
              <Alert variant="warning" title="Changing this is restricted">
                The base currency can only be changed before your first sale, purchase, or journal entry is recorded.
              </Alert>
            )}
          </Can>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Display Format" />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Select
            label="Date Format"
            value={draft.date_format ?? ""}
            onChange={(e) => set("date_format", e.target.value)}
            options={[
              { value: "YYYY-MM-DD", label: "YYYY-MM-DD" },
              { value: "DD/MM/YYYY", label: "DD/MM/YYYY" },
              { value: "MM/DD/YYYY", label: "MM/DD/YYYY" },
            ]}
          />
          <Select
            label="Time Format"
            value={draft.time_format ?? ""}
            onChange={(e) => set("time_format", e.target.value)}
            options={[
              { value: "24h", label: "24-hour" },
              { value: "12h", label: "12-hour (AM/PM)" },
            ]}
          />
          <Select
            label="Number Format"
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

      <div className="flex justify-end">
        <Button
          disabled={!isDirty}
          loading={isSaving}
          onClick={() => (original && draft.currency !== original.currency ? setConfirmCurrency(true) : onSave())}
        >
          Save Changes
        </Button>
      </div>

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
    <Alert variant="warning" title="Confirm changes">
      <div className="mt-2 flex gap-2">
        <Button size="sm" onClick={onConfirm}>
          Save anyway
        </Button>
        <Button size="sm" variant="outline" onClick={onCancel}>
          Review again
        </Button>
      </div>
    </Alert>
  );
}
