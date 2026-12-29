import { useQueries } from "@tanstack/react-query";
import { Clock, CornerDownLeft, Loader2, Package, Receipt, Search, Truck, User, Users, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { customersApi, suppliersApi } from "@/api/services/customers";
import { productsApi } from "@/api/services/products";
import { purchasingApi } from "@/api/services/purchasing";
import { salesApi } from "@/api/services/sales";
import { ACTIONS } from "@/app/config/actions";
import { visibleNavigation } from "@/app/config/navigation";
import { useTenant } from "@/app/providers/TenantProvider";
import { trapTab } from "@/components/ui/Modal";
import { PERMISSIONS } from "@/constants/permissions";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useCan } from "@/permissions/useCan";
import { cn } from "@/utils/cn";

import { COMMAND_PALETTE_OPEN_EVENT, isTyping } from "./commandPaletteEvents";

/** One line that can be opened. */
interface Entry {
  label: string;
  hint?: string;
  to: string;
  icon: LucideIcon;
}

const RECENT_KEY = "erp.recent";
const RECENT_MAX = 5;

/** Kept per shop, in this browser only. */
function readRecent(shop: string): Omit<Entry, "icon">[] {
  try {
    const all = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "{}");
    return Array.isArray(all[shop]) ? all[shop] : [];
  } catch {
    return [];
  }
}

function remember(shop: string, { label, hint, to }: Entry) {
  const recent = [{ label, hint, to }, ...readRecent(shop).filter((r) => r.to !== to)].slice(0, RECENT_MAX);
  // Only the shop that is open: a shared computer keeps no trail of the others.
  localStorage.setItem(RECENT_KEY, JSON.stringify({ [shop]: recent }));
}

/**
 * The one search of the app: records, pages and things to start. It opens with
 * Ctrl+K, "/", or the box in the top bar. Records come from the same list
 * endpoints as the pages, so a person finds here exactly what they may see
 * there; pages and actions they have no permission for are left out.
 */
export function CommandPalette() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((was) => !was);
      } else if (e.key === "/" && !isTyping(e.target) && !document.querySelector('[aria-modal="true"]')) {
        e.preventDefault();
        setOpen(true);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(COMMAND_PALETTE_OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(COMMAND_PALETTE_OPEN_EVENT, onOpen);
    };
  }, []);

  return open ? <Palette onClose={() => setOpen(false)} /> : null;
}

/** What matches at the start of a word comes before what matches inside one. */
function matching(entries: Entry[], text: string): Entry[] {
  const rank = ({ label, hint }: Entry) => {
    const name = label.toLowerCase();
    if (name.startsWith(text)) return 0;
    if (name.includes(` ${text}`)) return 1;
    return name.includes(text) || hint?.toLowerCase().includes(text) ? 2 : 3;
  };
  return entries.filter((e) => rank(e) < 3).sort((a, b) => rank(a) - rank(b));
}

function useRecords(text: string) {
  const { can } = useCan();
  const lists = [
    { title: "Orders", icon: Receipt, may: PERMISSIONS.order.view, find: async (p: Page) => (await salesApi.list(p)).results.map((o) => ({ label: o.order_number, hint: o.customer_name_snapshot || "Walk-in", to: `/app/sales/${o.id}` })) },
    { title: "Products", icon: Package, may: PERMISSIONS.product.view, find: async (p: Page) => (await productsApi.list(p)).results.map((r) => ({ label: r.name, hint: r.sku, to: `/app/products/${r.id}` })) },
    { title: "Customers", icon: User, may: PERMISSIONS.customer.view, find: async (p: Page) => (await customersApi.list(p)).results.map((c) => ({ label: c.display_name, hint: c.phone || c.email, to: `/app/customers/${c.id}` })) },
    { title: "Suppliers", icon: Users, may: PERMISSIONS.supplier.view, find: async (p: Page) => (await suppliersApi.list(p)).results.map((s) => ({ label: s.name, hint: s.code, to: `/app/suppliers/${s.id}` })) },
    { title: "Purchase orders", icon: Truck, may: PERMISSIONS.purchaseOrder.view, find: async (p: Page) => (await purchasingApi.list(p)).results.map((o) => ({ label: o.po_number, hint: o.supplier_name, to: `/app/purchases/${o.id}` })) },
  ];
  const enabled = text.length >= 2;
  const results = useQueries({
    queries: lists.map((list) => ({
      queryKey: ["global-search", list.title, text],
      queryFn: () => list.find({ search: text, page_size: 5 }),
      enabled: enabled && can(list.may),
    })),
  });
  return {
    groups: lists.map(({ title, icon }, i) => ({ title, entries: (results[i].data ?? []).map((r): Entry => ({ ...r, icon })) })),
    loading: enabled && results.some((r) => r.isFetching && !r.data),
    failed: enabled && results.some((r) => r.isError),
  };
}
type Page = { search: string; page_size: number };

function Palette({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { can, canAny } = useCan();
  const { tenant } = useTenant();
  const shop = tenant?.id ?? "";

  const text = query.trim().toLowerCase();
  const settled = useDebouncedValue(text, 250);
  const records = useRecords(settled);

  const actions = useMemo(() => ACTIONS.filter((a) => can(a.permission)).map(({ label, icon, to }): Entry => ({ label, icon, to })), [can]);
  const pages = useMemo(
    () =>
      visibleNavigation({ can, canAny }).flatMap((s): Entry[] =>
        s.items ? s.items.map((i) => ({ label: i.label, hint: s.label, to: i.to, icon: s.icon })) : [{ label: s.label, to: s.to!, icon: s.icon }],
      ),
    [can, canAny],
  );
  const recent = useMemo(() => readRecent(shop).map((r): Entry => ({ ...r, icon: Clock })), [shop]);

  const groups = (
    text
      ? [
          { title: "Start", entries: matching(actions, text).slice(0, 4) },
          { title: "Pages", entries: matching(pages, text).slice(0, 5) },
          ...(settled === text ? records.groups : []),
        ]
      : [
          { title: "Recent", entries: recent },
          { title: "Start", entries: actions },
          { title: "Pages", entries: pages },
        ]
  ).filter((g) => g.entries.length > 0);
  const flat = groups.flatMap((g) => g.entries);
  const chosen = Math.min(at, flat.length - 1);
  const waiting = text.length >= 2 && (settled !== text || records.loading);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.querySelector("input")?.focus();
    return () => {
      if (before?.isConnected) before.focus();
    };
  }, []);
  useEffect(() => {
    box.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [chosen]);

  const go = (entry: Entry) => {
    remember(shop, entry);
    onClose();
    navigate(entry.to);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (flat.length) setAt((chosen + (e.key === "ArrowDown" ? 1 : -1) + flat.length) % flat.length);
    } else if (e.key === "Enter" && flat[chosen]) {
      e.preventDefault();
      go(flat[chosen]);
    } else trapTab(e, box.current);
  };

  let row = -1;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:pt-[12vh]" onKeyDown={onKeyDown}>
      <div className="absolute inset-0 animate-[appear_120ms_ease-out] bg-scrim/60" onClick={onClose} aria-hidden />
      <div ref={box} role="dialog" aria-modal="true" aria-label="Search" className="relative flex max-h-[80dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-raised shadow-pop animate-[rise_140ms_ease-out]">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4">
          {waiting ? <Loader2 className="h-4.5 w-4.5 shrink-0 animate-spin text-slate-400" /> : <Search className="h-4.5 w-4.5 shrink-0 text-slate-400" />}
          <input
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-results"
            aria-activedescendant={flat.length ? `palette-${chosen}` : undefined}
            aria-label="Search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setAt(0);
            }}
            placeholder="Type a command or search…"
            className="bare h-13 min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400 focus-visible:outline-none"
          />
          <button type="button" onClick={onClose} className="rounded border border-slate-200 px-1.5 text-[11px] text-slate-500 hover:bg-slate-100">
            Esc
          </button>
        </div>
        <div id="palette-results" role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {groups.map((group) => (
            <div key={group.title} role="group" aria-label={group.title} className="mb-1">
              <p aria-hidden className="px-2.5 pt-1.5 pb-1 text-xs text-slate-500">
                {group.title}
              </p>
              {group.entries.map((entry) => {
                row += 1;
                const mine = row;
                const Icon = entry.icon;
                return (
                  <div
                    key={`${entry.to}-${entry.label}`}
                    id={`palette-${mine}`}
                    role="option"
                    aria-selected={mine === chosen}
                    onClick={() => go(entry)}
                    onMouseMove={() => mine !== chosen && setAt(mine)}
                    className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm", mine === chosen ? "bg-brand-50 text-brand-800" : "text-slate-700")}
                  >
                    <Icon className={cn("h-4 w-4 shrink-0", mine === chosen ? "text-brand-600" : "text-slate-400")} strokeWidth={1.75} />
                    <span className="truncate">{entry.label}</span>
                    {entry.hint && <span className="ml-auto truncate pl-3 text-xs text-slate-500">{entry.hint}</span>}
                    {mine === chosen && !entry.hint && <CornerDownLeft className="ml-auto h-3.5 w-3.5 text-brand-600" />}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <p role="status" className="empty:hidden px-4 pb-6 text-center text-sm text-slate-500">
          {text && !flat.length ? (waiting ? "Looking…" : `Nothing matches “${query.trim()}”.`) : records.failed ? "Some results could not be loaded." : ""}
        </p>
      </div>
    </div>
  );
}
