import { useQuery } from "@tanstack/react-query";
import { Suspense, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Outlet, useLocation, useNavigationType } from "react-router-dom";

import { settingsApi } from "@/api/services/settings";
import { useTenant } from "@/app/providers/TenantProvider";
import { applyLook } from "@/app/theme";
import { EmptyState } from "@/components/ui/EmptyState";
import { Store } from "lucide-react";
import { CommandPalette } from "./CommandPalette";
import { FullPageSpinner } from "./FullPageSpinner";
import { LoadTrouble } from "./LoadTrouble";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { Unreachable } from "./Unreachable";

/** The frame around every page: menu, top bar, search. */
export function AppShell() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { status, retry } = useTenant();
  const main = useRef<HTMLElement>(null);
  useScrollMemory(main, status === "ready");

  const { data: preferences } = useQuery({ queryKey: ["settings", "preferences"], queryFn: settingsApi.preferences.get, enabled: status === "ready" });
  useEffect(() => {
    if (preferences) applyLook(preferences);
  }, [preferences]);

  if (status === "loading") return <FullPageSpinner />;

  if (status === "none") {
    return (
      <div className="flex min-h-full items-center justify-center">
        <EmptyState icon={Store} title="You are not in a shop yet" description="Ask the owner of the shop to invite you, then sign in again." />
      </div>
    );
  }

  if (status === "error") return <Unreachable onRetry={retry} />;

  return (
    <div className="flex h-dvh overflow-hidden print:block print:h-auto print:overflow-visible">
      <a href="#main" className="sr-only z-50 rounded-lg bg-surface px-4 py-2 text-sm font-medium focus:not-sr-only focus:absolute focus:top-2 focus:left-2">
        Skip to the page
      </a>
      <CommandPalette />
      <Sidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main ref={main} id="main" tabIndex={-1} className="flex-1 overflow-y-auto p-4 outline-none md:p-6 print:overflow-visible print:p-0">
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

const places = new Map<string, number>();

/** A new page starts at the top; going back returns to where the list was. */
function useScrollMemory(main: RefObject<HTMLElement | null>, ready: boolean) {
  const { key, pathname } = useLocation();
  const how = useNavigationType();
  // A search or filter changes the key without leaving the page.
  const here = useRef(key);
  useLayoutEffect(() => {
    here.current = key;
  });

  useLayoutEffect(() => {
    const box = main.current;
    if (!box) return;
    const target = how === "POP" ? (places.get(key) ?? 0) : 0;
    box.scrollTop = target;

    // The list may still be loading: hold the place while it grows, for a moment.
    let watch: ResizeObserver | undefined;
    if (target && box.firstElementChild && typeof ResizeObserver !== "undefined") {
      watch = new ResizeObserver(() => {
        box.scrollTop = target;
        if (box.scrollTop === target) watch?.disconnect();
      });
      watch.observe(box.firstElementChild);
    }
    const stop = window.setTimeout(() => watch?.disconnect(), 3000);
    const save = () => places.set(here.current, box.scrollTop);
    const giveUp = () => watch?.disconnect();
    box.addEventListener("scroll", save, { passive: true });
    box.addEventListener("wheel", giveUp, { passive: true });
    return () => {
      window.clearTimeout(stop);
      watch?.disconnect();
      box.removeEventListener("scroll", save);
      box.removeEventListener("wheel", giveUp);
    };
    // A filter changes the address, not the page: no jump for that.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, main, ready]);
}
