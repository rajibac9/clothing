import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { settingsApi } from "@/api/services/settings";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { applyLook } from "@/app/theme";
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
  const queryClient = useQueryClient();
  const { isLoading, isError, draft, set, isDirty, save, isSaving } = useSettingsSection<UserPreference>(
    ["settings", "preferences"],
    settingsApi.preferences.get,
    settingsApi.preferences.update,
  );

  // Shown while choosing; what was saved comes back if it is not kept.
  useEffect(() => {
    if (draft) applyLook(draft);
  }, [draft]);
  const saved = queryClient.getQueryData<UserPreference>(["settings", "preferences"]);
  const latest = useRef(saved);
  latest.current = saved;
  useEffect(() => () => latest.current && applyLook(latest.current), []);

  if (isLoading || !draft) return <FullPageSpinner />;
  if (isError) return <Alert variant="danger">Couldn't load your preferences.</Alert>;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="My Preferences" description="How the app looks. Only for you." />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Colours"
            value={draft.theme}
            onChange={(e) => set("theme", e.target.value)}
            options={[
              { value: "system", label: "Same as this device" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
            ]}
          />
          <Select
            label="Lists"
            value={draft.table_density}
            onChange={(e) => set("table_density", e.target.value)}
            options={[
              { value: "comfortable", label: "Roomy" },
              { value: "compact", label: "Compact: more rows on the screen" },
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
