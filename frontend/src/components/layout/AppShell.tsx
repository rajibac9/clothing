import { Suspense, useState } from "react";
import { Outlet } from "react-router-dom";

import { useTenant } from "@/app/providers/TenantProvider";
import { Alert } from "@/components/ui/Alert";
import { CommandPalette } from "./CommandPalette";
import { FullPageSpinner } from "./FullPageSpinner";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

/** The professional ERP shell (spec section 6): topbar + collapsible
 * sidebar + main content outlet. Every authenticated `/app/*` route
 * renders inside this. */
export function AppShell() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { status } = useTenant();

  if (status === "loading") return <FullPageSpinner />;

  if (status === "none") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="max-w-sm">
          <Alert variant="warning" title="No business found">
            Your account isn't a member of any business yet. Contact your administrator, or have them invite you to
            an existing one.
          </Alert>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <CommandPalette />
      <Sidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          {status === "error" ? (
            <Alert variant="danger" title="Couldn't load your business context">
              Please refresh the page. If this keeps happening, contact support.
            </Alert>
          ) : (
            // Every route element is lazy() (app/router/index.tsx's own
            // "page()" helper) -- this is the one Suspense boundary that
            // covers all of them, so a route change fetches only that
            // page's own chunk instead of the whole app.
            <Suspense fallback={<FullPageSpinner />}>
              <Outlet />
            </Suspense>
          )}
        </main>
      </div>
    </div>
  );
}
