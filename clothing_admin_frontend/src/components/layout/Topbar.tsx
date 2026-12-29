import { useQuery } from "@tanstack/react-query";
import { CircleHelp, ExternalLink, Menu, Plus, Search } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { settingsApi } from "@/api/services/settings";
import { ACTIONS } from "@/app/config/actions";
import { Button } from "@/components/ui/Button";
import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";
import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";

import { COMMAND_KEY, openCommandPalette } from "./commandPaletteEvents";
import { NotificationBell } from "./NotificationBell";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { UserMenu } from "./UserMenu";

const ICON_BUTTON = "flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900";

export function Topbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const [help, setHelp] = useState(false);

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-surface px-3 md:px-6 print:hidden">
      <button type="button" aria-label="Open menu" onClick={onOpenMobileNav} className={`${ICON_BUTTON} -ml-1 md:hidden`}>
        <Menu className="h-5 w-5" />
      </button>

      <button
        type="button"
        onClick={openCommandPalette}
        aria-keyshortcuts="Control+K /"
        className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-left text-sm text-slate-500 transition-colors hover:border-slate-300 md:max-w-md"
      >
        <Search aria-hidden className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate">
          Search<span className="hidden sm:inline"> orders, products, customers, pages</span>
        </span>
        <kbd className="hidden rounded border border-slate-200 bg-surface px-1.5 font-sans text-[11px] text-slate-500 md:block">{COMMAND_KEY} K</kbd>
      </button>

      <div className="ml-auto flex items-center gap-1">
        <NewMenu />
        <WebsiteLink />
        <button type="button" title="Help and shortcuts (?)" aria-label="Help" onClick={() => setHelp(true)} className={`${ICON_BUTTON} hidden sm:flex`}>
          <CircleHelp className="h-4.5 w-4.5" />
        </button>
        <NotificationBell />
        <UserMenu />
      </div>
      <ShortcutsDialog open={help} onOpenChange={setHelp} />
    </header>
  );
}

function NewMenu() {
  const { can } = useCan();
  const navigate = useNavigate();
  const actions = ACTIONS.filter((a) => a.daily && can(a.permission));
  if (!actions.length) return null;

  return (
    <Dropdown
      className="w-56"
      trigger={({ open, toggle }) => (
        <Button variant="outline" onClick={toggle} aria-expanded={open} aria-label="Start something new" className="mr-1 px-2.5 sm:px-3">
          <Plus className="h-4 w-4" /> <span className="hidden sm:inline">New</span>
        </Button>
      )}
    >
      {(close) =>
        actions.map(({ label, icon: Icon, to }) => (
          <DropdownItem
            key={label}
            onClick={() => {
              close();
              navigate(to);
            }}
          >
            <Icon className="h-4 w-4 text-slate-400" /> {label.replace(/^New /, "")}
          </DropdownItem>
        ))
      }
    </Dropdown>
  );
}

/** Straight to the shop's own website, when it has one. */
function WebsiteLink() {
  const { can } = useCan();
  const { data: stores } = useQuery({
    queryKey: ["settings", "stores"],
    queryFn: settingsApi.stores.list,
    enabled: can(PERMISSIONS.store.view),
    staleTime: 10 * 60_000,
  });
  const store = stores?.find((s) => s.is_active);
  if (!store) return null;
  return (
    <a href={`https://${store.domain}`} target="_blank" rel="noopener noreferrer" title={`Open ${store.domain}`} aria-label="Open the website" className={`${ICON_BUTTON} hidden sm:flex`}>
      <ExternalLink className="h-4.5 w-4.5" />
    </a>
  );
}
