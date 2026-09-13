import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useSettingsSection } from "./useSettingsSection";

interface UserPreference {
  theme: string;
  language: string;
  timezone: string;
  table_density: string;
}

/** Personal, not a business setting (Phase 24 spec section 49) -- stored
 * separately, self-scoped, no RBAC permission beyond tenant membership. */
export function PreferencesPage() {
  const { isLoading, isError, draft, set, isDirty, save, isSaving } = useSettingsSection<UserPreference>(
    ["settings", "preferences"],
    settingsApi.preferences.get,
    settingsApi.preferences.update,
  );

  if (isLoading || !draft) return <FullPageSpinner />;
  if (isError) return <Alert variant="danger">Couldn't load your preferences.</Alert>;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="My Preferences" description="Personal display settings -- only visible to you." />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Theme"
            value={draft.theme}
            onChange={(e) => set("theme", e.target.value)}
            options={[
              { value: "system", label: "Match System" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
          />
          <Select
            label="Table Density"
            value={draft.table_density}
            onChange={(e) => set("table_density", e.target.value)}
            options={[
              { value: "comfortable", label: "Comfortable" },
              { value: "compact", label: "Compact" },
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
