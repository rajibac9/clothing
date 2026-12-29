import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, LogOut, Monitor, Moon, Settings, Sun, User } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { settingsApi } from "@/api/services/settings";
import { applyLook, currentLook } from "@/app/theme";
import { useAuth } from "@/auth/AuthContext";
import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";
import { useToast } from "@/components/ui/ToastProvider";
import { friendlyErrorMessage } from "@/utils/apiError";
import { initials } from "@/utils/format";

const THEMES = [
  { key: "light", label: "Light", icon: Sun },
  { key: "dark", label: "Dark", icon: Moon },
  { key: "system", label: "Same as this device", icon: Monitor },
];

export function UserMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  // The server keeps an owner's colours with the shop. A platform admin goes through
  // many shops: theirs stay on this computer.
  const [own, setOwn] = useState(() => currentLook().theme);
  const isPlatformAdmin = user?.is_platform_admin;
  const theme = isPlatformAdmin ? own : queryClient.getQueryData<{ theme: string }>(["settings", "preferences"])?.theme;

  const chooseTheme = useMutation({
    mutationFn: (next: string) => settingsApi.preferences.update({ theme: next }),
    onMutate: (next) => applyLook({ theme: next }),
    onSuccess: (saved) => queryClient.setQueryData(["settings", "preferences"], saved),
    onError: (err) => {
      if (theme) applyLook({ theme });
      push({ variant: "error", title: "Couldn't save that", description: friendlyErrorMessage(err) });
    },
  });

  if (!user) return null;
  const name = `${user.first_name} ${user.last_name}`.trim() || user.email;

  return (
    <Dropdown
      className="w-60"
      trigger={({ open, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-label={`${initials(name)} User menu`.trim()}
          className="ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800 transition-colors hover:bg-brand-200"
        >
          {initials(name) || <User className="h-4 w-4" />}
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="border-b border-slate-100 px-3 pt-1.5 pb-2.5">
            <p className="truncate text-sm font-medium text-slate-900">{name}</p>
            {name !== user.email && <p className="truncate text-xs text-slate-500">{user.email}</p>}
          </div>
          <div role="group" aria-label="Colours" className="border-b border-slate-100 py-1">
            {THEMES.map(({ key, label, icon: Icon }) => (
              <DropdownItem key={key} onClick={() => {
                  if (!isPlatformAdmin) return chooseTheme.mutate(key);
                  applyLook({ theme: key });
                  setOwn(key);
                }}>
                <Icon className="h-4 w-4 text-slate-400" /> {label}
                {theme === key && <Check aria-label="Chosen" className="ml-auto h-4 w-4 text-brand-600" />}
              </DropdownItem>
            ))}
          </div>
          <div className="pt-1">
            {!isPlatformAdmin && (
              <DropdownItem
                onClick={() => {
                  close();
                  navigate("/app/settings/preferences");
                }}
              >
                <Settings className="h-4 w-4 text-slate-400" /> Preferences
              </DropdownItem>
            )}
            <DropdownItem
              onClick={async () => {
                close();
                await logout();
              }}
            >
              <LogOut className="h-4 w-4 text-slate-400" /> Log out
            </DropdownItem>
          </div>
        </>
      )}
    </Dropdown>
  );
}
