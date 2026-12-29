import { Menu } from "lucide-react";
import { Suspense, useRef, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";

import { PLATFORM_NAVIGATION } from "@/app/config/navigation";
import { useAuth } from "@/auth/AuthContext";
import { useScrollMemory } from "@/hooks/useScrollMemory";
import { ShopMark } from "@/components/shop/ShopMark";
import { cn } from "@/utils/cn";

import { FullPageSpinner } from "./FullPageSpinner";
import { LoadTrouble } from "./LoadTrouble";
import { ShopFinder } from "./ShopFinder";
import { Sidebar } from "./Sidebar";
import { UserMenu } from "./UserMenu";

/** The frame around the platform's own pages. Nobody else gets in; the server says so too. */
export function PlatformShell() {
  const { user } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  useScrollMemory(main, true);

  if (!user?.is_platform_admin) return <Navigate to="/app/dashboard" replace />;

  return (
    <div className="flex h-dvh overflow-hidden print:block print:h-auto print:overflow-visible">
      <a href="#main" className="sr-only z-50 rounded-lg bg-surface px-4 py-2 text-sm font-medium focus:not-sr-only focus:absolute focus:top-2 focus:left-2">
        Skip to the page
      </a>
      <Sidebar sections={PLATFORM_NAVIGATION} top={(compact) => <Platform compact={compact} />} mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-15 shrink-0 items-center gap-2 border-b border-slate-200 px-3 md:px-8 print:hidden">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileNavOpen(true)}
            className="-ml-1 flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <ShopFinder />
          <div className="ml-auto">
            <UserMenu />
          </div>
        </header>
        <main ref={main} id="main" tabIndex={-1} className="relative flex-1 overflow-y-auto px-4 pt-5 pb-10 outline-none md:px-8 md:pt-7 print:overflow-visible print:p-0">
          <div className="mx-auto w-full max-w-[90rem]">
            <LoadTrouble />
            <Suspense fallback={<FullPageSpinner />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}

function Platform({ compact }: { compact: boolean }) {
  return (
    <div className={cn("flex w-full items-center gap-2.5 px-1.5 py-1.5", compact && "justify-center px-0")} title={compact ? "Platform admin" : undefined}>
      <ShopMark name="Platform" className="h-9 w-9 rounded-lg" />
      <span className={cn("min-w-0 flex-1 leading-tight", compact && "sr-only")}>
        <span className="block truncate text-sm font-semibold text-slate-900">Platform admin</span>
        <span className="block truncate text-xs text-slate-500">All shops</span>
      </span>
    </div>
  );
}
