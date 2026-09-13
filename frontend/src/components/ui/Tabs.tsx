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

export function Tabs({ items, active, onChange }: TabsProps) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-slate-200">
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role="tab"
          aria-selected={active === item.key}
          onClick={() => onChange(item.key)}
          className={cn(
            "relative -mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
            active === item.key
              ? "border-brand-600 text-brand-600"
              : "border-transparent text-slate-500 hover:text-slate-700",
          )}
        >
          {item.label}
          {item.count !== undefined && (
            <span className="rounded-full bg-slate-100 px-1.5 text-xs text-slate-600">{item.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}
