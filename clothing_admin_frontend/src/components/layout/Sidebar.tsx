import { ChevronRight, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";

import { activeAddress, visibleNavigation, type NavItem, type NavSection } from "@/app/config/navigation";
import { trapTab } from "@/components/ui/Modal";
import { useOrderCounts } from "@/hooks/useOrderCounts";
import { useCan } from "@/permissions/useCan";
import { cn } from "@/utils/cn";

import { TenantSwitcher } from "./TenantSwitcher";

const COLLAPSED_KEY = "erp.sidebarCollapsed";
const OPEN_KEY = "erp.sidebarOpen";

const ROW = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[0.4375rem] text-left text-sm transition-colors focus-visible:-outline-offset-2";
const rowTone = (active: boolean) => (active ? "bg-surface font-semibold text-slate-900 shadow-card [&>svg]:text-brand-500" : "text-slate-600 hover:bg-slate-200/50 hover:text-slate-900");

function rememberedGroups(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(OPEN_KEY) ?? "");
    if (Array.isArray(saved)) return saved.slice(0, 1).map(String);
  } catch {
    // Nothing remembered yet.
  }
  return ["Sell"];
}

function Count({ n }: { n: number }) {
  return (
    <span className="ml-auto min-w-5 rounded bg-warning-100 px-1 text-center text-xs font-medium tabular-nums text-warning-700">
      {n}
      <span className="sr-only"> waiting for a call</span>
    </span>
  );
}

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

/** The menu of the open shop. */
export function ShopSidebar(props: SidebarProps) {
  const { can, canAny } = useCan();
  const { waiting = 0 } = useOrderCounts();
  const sections = useMemo(() => visibleNavigation({ can, canAny }), [can, canAny]);
  return <Sidebar {...props} sections={sections} waiting={waiting} top={(compact) => <TenantSwitcher compact={compact} />} />;
}

export function Sidebar({ mobileOpen, onCloseMobile, sections, waiting = 0, top }: SidebarProps & { sections: NavSection[]; waiting?: number; top: (compact: boolean) => ReactNode }) {
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === "1");
  const [open, setOpen] = useState(rememberedGroups);

  const active = activeAddress(sections, pathname);
  const activeGroup = sections.find((s) => s.items?.some((i) => i.to === active))?.label;

  // Arriving on a page opens its group. Closing it again is respected. One group is
  // open at a time: with all of them open the menu is longer than the screen.
  useEffect(() => {
    if (activeGroup) setOpen((groups) => (groups.includes(activeGroup) ? groups : [activeGroup]));
  }, [activeGroup]);
  useEffect(() => localStorage.setItem(OPEN_KEY, JSON.stringify(open)), [open]);
  useEffect(() => localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0"), [collapsed]);

  const toggle = (label: string) => setOpen((groups) => (groups.includes(label) ? [] : [label]));
  const menu = { sections, active, activeGroup, waiting };

  return (
    <>
      <aside className={cn("hidden shrink-0 flex-col border-r border-slate-200 bg-rail md:flex print:hidden", collapsed ? "w-14" : "w-60")}>
        <div className="flex h-15 shrink-0 items-center px-2">{top(collapsed)}</div>
        {collapsed ? <Rail {...menu} /> : <FullMenu {...menu} open={open} onToggle={toggle} />}
        <div className="shrink-0 p-2">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Show the full menu" : undefined}
            title={collapsed ? "Show the full menu" : undefined}
            className={cn(ROW, "text-slate-500 hover:bg-slate-200/50 hover:text-slate-900", collapsed && "justify-center px-0")}
          >
            {collapsed ? <PanelLeftOpen className="h-4.5 w-4.5" /> : <PanelLeftClose className="h-4.5 w-4.5" />}
            {!collapsed && "Hide the menu"}
          </button>
        </div>
      </aside>

      {mobileOpen && <Drawer {...menu} top={top(false)} open={open} onToggle={toggle} onClose={onCloseMobile} />}
    </>
  );
}

interface MenuProps {
  sections: NavSection[];
  active: string | null;
  activeGroup?: string;
  waiting: number;
}

function ItemLink({ item, active, waiting, onOpen }: { item: NavItem; active: boolean; waiting: number; onOpen?: () => void }) {
  return (
    <Link to={item.to} onClick={onOpen} aria-current={active ? "page" : undefined} className={cn(ROW, rowTone(active))}>
      {item.label}
      {item.counted && waiting > 0 && <Count n={waiting} />}
    </Link>
  );
}

function FullMenu({ sections, active, activeGroup, waiting, open, onToggle, onOpen }: MenuProps & { open: string[]; onToggle: (label: string) => void; onOpen?: () => void }) {
  return (
    <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pt-1 pb-3">
      {sections.map((section) => {
        const Icon = section.icon;
        if (!section.items) {
          const isActive = section.to === active;
          return (
            <Link key={section.label} to={section.to!} onClick={onOpen} aria-current={isActive ? "page" : undefined} className={cn(ROW, rowTone(isActive))}>
              <Icon className="h-4.5 w-4.5 shrink-0" strokeWidth={1.75} />
              {section.label}
            </Link>
          );
        }
        const isOpen = open.includes(section.label);
        const holdsActive = section.label === activeGroup;
        return (
          <div key={section.label}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => onToggle(section.label)}
              className={cn(ROW, "hover:bg-slate-200/50 hover:text-slate-900", holdsActive ? "font-medium text-slate-900" : "text-slate-600")}
            >
              <Icon className="h-4.5 w-4.5 shrink-0" strokeWidth={1.75} />
              {section.label}
              {!isOpen && waiting > 0 && section.items.some((i) => i.counted) && <Count n={waiting} />}
              <ChevronRight className={cn("h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform", isOpen ? "ml-auto rotate-90" : waiting > 0 && section.items.some((i) => i.counted) ? "" : "ml-auto")} />
            </button>
            {isOpen && (
              <div className="mt-0.5 mb-1 ml-[1.1875rem] flex flex-col gap-0.5 border-l border-slate-200 pl-2.5">
                {section.items.map((item) => (
                  <ItemLink key={item.to} item={item} active={item.to === active} waiting={waiting} onOpen={onOpen} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

/** Icons only. A group opens beside its icon. */
function Rail({ sections, active, activeGroup, waiting }: MenuProps) {
  const [fly, setFly] = useState<{ section: NavSection; top: number } | null>(null);
  const box = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  useEffect(() => setFly(null), [pathname]);
  useEffect(() => {
    if (!fly) return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setFly(null);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [fly]);

  return (
    <nav
      ref={box}
      aria-label="Main"
      className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-3 [scrollbar-width:none]"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !fly) return;
        box.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
        setFly(null);
      }}
    >
      {sections.map((section) => {
        const Icon = section.icon;
        const isActive = section.items ? section.label === activeGroup : section.to === active;
        const look = cn("relative flex h-9 w-full shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:-outline-offset-2", rowTone(isActive));
        const counted = waiting > 0 && section.items?.some((i) => i.counted);
        if (!section.items) {
          return (
            <Link key={section.label} to={section.to!} title={section.label} aria-label={section.label} aria-current={isActive ? "page" : undefined} className={look}>
              <Icon className="h-4.5 w-4.5" strokeWidth={1.75} />
            </Link>
          );
        }
        const isOpen = fly?.section.label === section.label;
        return (
          <div key={section.label}>
            <button
              type="button"
              title={isOpen ? undefined : section.label}
              aria-label={section.label}
              aria-expanded={isOpen}
              onClick={(e) => setFly(isOpen ? null : { section, top: e.currentTarget.getBoundingClientRect().top })}
              className={look}
            >
              <Icon className="h-4.5 w-4.5" strokeWidth={1.75} />
              {counted && <span aria-hidden className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-warning-500 ring-2 ring-rail" />}
            </button>
            {isOpen && (
              <div
                className="fixed left-14 z-40 ml-1 flex w-52 flex-col gap-0.5 rounded-xl border border-slate-200 bg-raised p-1.5 shadow-pop"
                style={{ top: Math.min(fly.top, window.innerHeight - section.items.length * 34 - 56) }}
              >
                <p className="px-2.5 py-1 text-xs text-slate-500">{section.label}</p>
                {section.items.map((item) => (
                  <ItemLink key={item.to} item={item} active={item.to === active} waiting={waiting} onOpen={() => setFly(null)} />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function Drawer({ onClose, top, ...menu }: MenuProps & { top: ReactNode; open: string[]; onToggle: (label: string) => void; onClose: () => void }) {
  const box = useRef<HTMLElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => before?.focus();
  }, []);

  return (
    <div
      className="fixed inset-0 z-40 md:hidden"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
        trapTab(e, box.current);
      }}
    >
      <div className="absolute inset-0 bg-scrim/60" onClick={onClose} aria-hidden />
      <aside ref={box} role="dialog" aria-modal="true" aria-label="Menu" tabIndex={-1} className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] animate-[appear_140ms_ease-out] flex-col bg-rail shadow-pop outline-none">
        <div className="flex h-14 shrink-0 items-center gap-1 px-2">
          <div className="min-w-0 flex-1">{top}</div>
          <button type="button" aria-label="Close the menu" onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <FullMenu {...menu} onOpen={onClose} />
      </aside>
    </div>
  );
}
