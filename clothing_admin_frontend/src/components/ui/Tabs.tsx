import { useEffect, useRef, type KeyboardEvent } from "react";

import { cn } from "@/utils/cn";

export interface TabItem {
  key: string;
  label: string;
  count?: number;
}

interface TabsProps {
  items: TabItem[];
  active: string;
  onChange: (key: string) => void;
}

/** Arrow keys move between tabs; on a phone the row scrolls sideways. */
export function Tabs({ items, active, onChange }: TabsProps) {
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tab = row.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (row.current && tab) row.current.scrollLeft = tab.offsetLeft - row.current.clientWidth / 2 + tab.offsetWidth / 2;
  }, [active]);

  const onKeyDown = (e: KeyboardEvent) => {
    const at = items.findIndex((i) => i.key === active);
    const to = { ArrowRight: (at + 1) % items.length, ArrowLeft: (at - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    onChange(items[to].key);
    row.current?.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus();
  };

  return (
    <div ref={row} role="tablist" onKeyDown={onKeyDown} className="relative flex gap-1 overflow-x-auto border-b border-slate-200 [scrollbar-width:none]">
      {items.map((item) => {
        const selected = active === item.key;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected || !items.some((i) => i.key === active) ? 0 : -1}
            onClick={() => onChange(item.key)}
            className={cn(
              "flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors focus-visible:-outline-offset-2",
              selected ? "border-brand-600 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900",
            )}
          >
            {item.label}
            {item.count !== undefined && (
              <span className={cn("min-w-5 rounded px-1 text-center text-xs tabular-nums", selected ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-600")}>
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
