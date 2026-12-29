import { HelpCircle, Menu } from "lucide-react";

import { BranchSwitcher } from "./BranchSwitcher";
import { CommandPaletteHint } from "./CommandPalette";
import { GlobalSearch } from "./GlobalSearch";
import { NotificationBell } from "./NotificationBell";
import { TenantSwitcher } from "./TenantSwitcher";
import { UserMenu } from "./UserMenu";

export function Topbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4">
      <button
        type="button"
        aria-label="Open menu"
        onClick={onOpenMobileNav}
        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>

      <TenantSwitcher />
      <BranchSwitcher />

      <div className="mx-auto hidden flex-1 items-center justify-center gap-2 px-4 md:flex">
        <GlobalSearch />
        <CommandPaletteHint />
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <button
          type="button"
          title="Help & documentation"
          aria-label="Help"
          className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
        >
          <HelpCircle className="h-5 w-5" />
        </button>
        <NotificationBell />
        <UserMenu />
      </div>
    </header>
  );
}
