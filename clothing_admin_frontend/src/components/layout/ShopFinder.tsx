import { useQuery } from "@tanstack/react-query";
import { CornerDownLeft, Search } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";

import { platformApi } from "@/api/services/platform";
import { ShopMark } from "@/components/shop/ShopMark";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { ShopRow } from "@/types/platform";
import { cn } from "@/utils/cn";

import { COMMAND_KEY } from "./commandPaletteEvents";

/** From anywhere on the platform to any shop, by its name, owner or website. */
export function ShopFinder() {
  const navigate = useNavigate();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const asked = useDebouncedValue(text.trim(), 250);
  const { data, isError } = useQuery({
    queryKey: ["platform-find", asked],
    queryFn: () => platformApi.shops({ search: asked, page_size: 7 }),
    enabled: open,
    placeholderData: (before) => before,
  });
  const shops = data?.results ?? [];
  const chosen = Math.min(at, shops.length - 1);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]");
      const wanted = ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing);
      if (!wanted || document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      field.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (shop: ShopRow) => {
    setText("");
    setOpen(false);
    field.current?.blur();
    navigate(`/platform/shops/${shop.id}`);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      setOpen(false);
      field.current?.blur();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (shops.length) setAt((chosen + (e.key === "ArrowDown" ? 1 : -1) + shops.length) % shops.length);
    } else if (e.key === "Enter" && shops[chosen] && asked === text.trim()) go(shops[chosen]);
  };

  return (
    <div className="relative min-w-0 flex-1 md:max-w-md" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
      <input
        ref={field}
        type="text"
        role="combobox"
        aria-label="Find a shop"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && shops.length ? `${id}-${chosen}` : undefined}
        aria-keyshortcuts="Control+K /"
        autoComplete="off"
        placeholder="Find a shop"
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value);
          setAt(0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        className="h-10 w-full rounded-lg border border-slate-200 pr-16 pl-9 text-sm text-slate-900 shadow-card placeholder:text-slate-500 hover:border-slate-300"
      />
      {!open && <kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-slate-200 px-1.5 font-sans text-[11px] text-slate-500 md:block">{COMMAND_KEY} K</kbd>}
      <div id={`${id}-list`} role="listbox" aria-label="Shops" hidden={!open} className="absolute inset-x-0 top-full z-30 mt-1.5 rounded-xl border border-slate-200 bg-raised p-1 shadow-pop">
        {shops.map((shop, i) => (
          <div
            key={shop.id}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === chosen}
            // Before the field loses the focus and the list closes.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => go(shop)}
            onMouseMove={() => i !== chosen && setAt(i)}
            className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm", i === chosen && "bg-slate-100")}
          >
            <ShopMark name={shop.name} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate font-medium text-slate-900">{shop.name}</span>
              <span className="block truncate text-[13px] text-slate-500">{shop.owners[0]?.email ?? "No owner"}</span>
            </span>
            {i === chosen && <CornerDownLeft aria-hidden className="h-3.5 w-3.5 text-slate-400" />}
          </div>
        ))}
        {!shops.length && <p className="px-3 py-4 text-center text-sm text-slate-500">{isError ? "The shops did not load." : !data ? "Looking…" : asked ? `No shop matches “${asked}”.` : "No shops yet."}</p>}
      </div>
    </div>
  );
}
