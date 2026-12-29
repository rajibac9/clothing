import { useQuery } from "@tanstack/react-query";
import { Suspense, useEffect, useRef, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";

import { settingsApi } from "@/api/services/settings";
import { useTenant } from "@/app/providers/TenantProvider";
import { applyLook } from "@/app/theme";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuth } from "@/auth/AuthContext";
import { useScrollMemory } from "@/hooks/useScrollMemory";
import { PauseCircle, Store } from "lucide-react";
import { CommandPalette } from "./CommandPalette";
import { FullPageSpinner } from "./FullPageSpinner";
import { LoadTrouble } from "./LoadTrouble";
import { ShopSidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { Unreachable } from "./Unreachable";
import { VisitBar } from "./VisitBar";

/** The frame around every page: menu, top bar, search. */
export function AppShell() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { status, retry, tenants, isPlatformAdmin } = useTenant();
  const { logout } = useAuth();
  const main = useRef<HTMLElement>(null);
  useScrollMemory(main, status === "ready");

  const { data: preferences } = useQuery({ queryKey: ["settings", "preferences"], queryFn: settingsApi.preferences.get, enabled: status === "ready" && !isPlatformAdmin });
  useEffect(() => {
    if (preferences) applyLook(preferences);
  }, [preferences]);

  if (status === "loading") return <FullPageSpinner />;

  if (status === "unchosen") return <Navigate to="/platform/shops" replace />;

  if (status === "none" || status === "paused") {
    const signOut = (
      <Button variant="outline" onClick={() => void logout()}>
        Sign out
      </Button>
    );
    return (
      <main className="flex min-h-dvh items-center justify-center">
        {status === "none" ? (
          <EmptyState alone icon={Store} title="You are not in a shop yet" description="Ask the owner of the shop to invite you, then sign in again." action={signOut} />
        ) : (
          <EmptyState
            alone
            icon={PauseCircle}
            title={`${tenants[0]?.name ?? "Your shop"} is paused`}
            description="Nobody can work in it for now, and its website takes no orders. Nothing was deleted. Call the people who run the platform to open it again."
            action={signOut}
          />
        )}
      </main>
    );
  }

  if (status === "error") return <Unreachable onRetry={retry} />;

  return (
    <div className="flex h-dvh overflow-hidden print:block print:h-auto print:overflow-visible">
      <a href="#main" className="sr-only z-50 rounded-lg bg-surface px-4 py-2 text-sm font-medium focus:not-sr-only focus:absolute focus:top-2 focus:left-2">
        Skip to the page
      </a>
      <CommandPalette />
      <ShopSidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        {isPlatformAdmin && <VisitBar />}
        <Topbar onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main ref={main} id="main" tabIndex={-1} className="relative flex-1 overflow-y-auto px-4 pt-5 pb-10 outline-none md:px-8 md:pt-7 print:overflow-visible print:p-0">
          <div className="mx-auto w-full max-w-[90rem]">
            <LoadTrouble />
            {/* Every page is its own file: this is what shows while one loads. */}
            <Suspense fallback={<FullPageSpinner />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
