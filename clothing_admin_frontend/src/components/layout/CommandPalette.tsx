import {
  Boxes,
  FileText,
  Package,
  Receipt,
  ShoppingCart,
  Truck,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

/** Shared between CommandPalette (the listener) and CommandPaletteHint
 * (the clickable topbar badge) so both open the SAME palette instance
 * rather than each owning a competing copy of its state. */
export const COMMAND_PALETTE_OPEN_EVENT = "command-palette:open";

import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";
import { cn } from "@/utils/cn";

interface Action {
  label: string;
  hint?: string;
  icon: LucideIcon;
  to: string;
  permission?: string;
}

/**
 * Quick Actions (spec sections 24/54/90) -- a keyboard-first shortcut to
 * the create-flows and busiest destinations a retailer reaches for
 * dozens of times a day, so they never have to click through the
 * sidebar for "new sale" or "new product". Every entry is the exact
 * same route + permission code the sidebar/list-page button already
 * uses -- never a second, competing way to reach a page, and never
 * visible for an action the current user's own RBAC doesn't grant
 * (`useCan()` reads the same GET /tenants/current/ permission list
 * every other guard in this app reads from).
 */
const ACTIONS: Action[] = [
  { label: "New Sale", hint: "Create a sales order", icon: Receipt, to: "/app/sales/new", permission: PERMISSIONS.order.create },
  { label: "Open POS", hint: "Point of sale terminal", icon: ShoppingCart, to: "/app/pos", permission: PERMISSIONS.posSale.create },
  { label: "New Product", icon: Package, to: "/app/products/new", permission: PERMISSIONS.product.create },
  { label: "New Purchase Order", icon: Truck, to: "/app/purchases/new", permission: PERMISSIONS.purchaseOrder.create },
  { label: "New Customer", icon: UserPlus, to: "/app/customers/new", permission: PERMISSIONS.customer.create },
  { label: "New Supplier", icon: Users, to: "/app/suppliers/new", permission: PERMISSIONS.supplier.create },
  { label: "New Expense", icon: Wallet, to: "/app/expenses/new", permission: PERMISSIONS.expense.create },
  { label: "Receive Stock", icon: Boxes, to: "/app/inventory/receive", permission: PERMISSIONS.inventoryStock.receive },
  { label: "New Stock Transfer", icon: Boxes, to: "/app/inventory/transfers/new", permission: PERMISSIONS.inventoryTransfer.create },
  { label: "New Journal Entry", icon: FileText, to: "/app/accounting/journals/new", permission: PERMISSIONS.accountingJournal.create },
  { label: "Go to Dashboard", icon: Receipt, to: "/app/dashboard" },
  { label: "Go to Reports", icon: FileText, to: "/app/reports", permission: PERMISSIONS.reportsDashboard.view },
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { can } = useCan();

  const available = useMemo(() => ACTIONS.filter((a) => !a.permission || can(a.permission)), [can]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return available;
    return available.filter((a) => a.label.toLowerCase().includes(q) || a.hint?.toLowerCase().includes(q));
  }, [available, query]);

  const openPalette = () => {
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
  };

  // Global Ctrl+K / Cmd+K trigger -- works from anywhere in the app
  // shell, not just when a particular input has focus. Also listens for
  // the same COMMAND_PALETTE_OPEN_EVENT the topbar's clickable "⌘K"
  // hint dispatches, so mouse and keyboard both open the exact same
  // palette instance rather than two competing implementations.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => {
          if (prev) return false;
          setQuery("");
          setActiveIndex(0);
          return true;
        });
      }
      if (e.key === "Escape") setOpen(false);
    };
    const openHandler = () => openPalette();
    window.addEventListener("keydown", handler);
    window.addEventListener(COMMAND_PALETTE_OPEN_EVENT, openHandler);
    return () => {
      window.removeEventListener("keydown", handler);
      window.removeEventListener(COMMAND_PALETTE_OPEN_EVENT, openHandler);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- openPalette is stable in intent (always resets+opens); re-subscribing on every render would be wasteful for a plain window listener.
  }, []);

  // Focusing the input is a real synchronize-with-the-DOM effect (it
  // can't be derived at render time) -- everything else the palette
  // resets on open happens directly at the point something sets `open`
  // to true instead (openPalette / the Ctrl+K handler above).
  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  const onQueryChange = (value: string) => {
    setQuery(value);
    setActiveIndex(0);
  };

  const runAction = (action: Action) => {
    setOpen(false);
    navigate(action.to);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && filtered[activeIndex]) {
      e.preventDefault();
      runAction(filtered[activeIndex]);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-24">
      <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Quick actions" className="relative w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-2xl">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Type a command or search..."
          className="w-full border-b border-slate-100 px-4 py-3 text-sm outline-none placeholder:text-slate-400"
        />
        <div className="max-h-80 overflow-y-auto py-1.5">
          {filtered.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-400">No matching actions.</p>
          ) : (
            filtered.map((action, i) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => runAction(action)}
                  onMouseEnter={() => setActiveIndex(i)}
                  className={cn(
                    "flex w-full items-center gap-3 px-4 py-2 text-left text-sm",
                    i === activeIndex ? "bg-brand-50 text-brand-700" : "text-slate-700",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="flex-1">{action.label}</span>
                  {action.hint && <span className="text-xs text-slate-400">{action.hint}</span>}
                </button>
              );
            })
          )}
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2 text-xs text-slate-400">
          <span>↑↓ to navigate, ↵ to select</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}

/** The small "⌘K" affordance shown in the topbar -- discoverable
 * (spec section 24: "do not make shortcuts hard to discover") without
 * cluttering the header with a second search-shaped input. Clicking it
 * dispatches COMMAND_PALETTE_OPEN_EVENT so mouse users get the exact
 * same palette the keyboard shortcut opens, never a second instance. */
export function CommandPaletteHint() {
  const isMac = typeof navigator !== "undefined" && navigator.platform.toUpperCase().includes("MAC");
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(COMMAND_PALETTE_OPEN_EVENT))}
      aria-label="Open quick actions"
      title="Quick actions"
      className="hidden select-none items-center gap-0.5 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 hover:bg-slate-100 md:inline-flex"
    >
      {isMac ? "⌘" : "Ctrl"}K
    </button>
  );
}
