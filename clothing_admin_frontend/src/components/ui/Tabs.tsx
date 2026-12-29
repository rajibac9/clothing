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
  /** A choice under a choice looks lighter than the row above it. */
  inner?: boolean;
}

/** Arrow keys move between tabs; on a phone the row scrolls sideways. */
export function Tabs({ items, active, onChange, inner }: TabsProps) {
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
    <div ref={row} role="tablist" onKeyDown={onKeyDown} className={cn("relative flex overflow-x-auto [scrollbar-width:none]", inner ? "gap-1 p-0.5" : "gap-5 border-b border-slate-200")}>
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
              "flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-medium transition-colors focus-visible:-outline-offset-2",
              inner ? "h-9 rounded-lg px-3" : "border-b-2 px-0.5 pt-1.5 pb-2.5",
              inner && (selected ? "bg-slate-200 text-slate-900" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"),
              !inner && (selected ? "border-brand-500 text-slate-900" : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-900"),
            )}
          >
            {item.label}
            {item.count !== undefined && (
              <span className={cn("min-w-5 rounded-md px-1.5 text-center text-xs tabular-nums", selected ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-600")}>
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
