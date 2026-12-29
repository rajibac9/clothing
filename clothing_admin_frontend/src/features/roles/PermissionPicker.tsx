import { useMemo, useState } from "react";

import { SearchInput } from "@/components/ui/SearchInput";
import type { Permission } from "@/types/roles";
import { statusLabel } from "@/utils/statusVariant";
import { permissionAreas } from "./permissionWords";

interface PermissionPickerProps {
  permissions: Permission[];
  selected: Set<string>;
  onChange: (selected: Set<string>) => void;
}

/** Four hundred switches, folded into the parts of the shop they belong to. */
export function PermissionPicker({ permissions, selected, onChange }: PermissionPickerProps) {
  const [text, setText] = useState("");
  const areas = useMemo(() => permissionAreas(permissions, text), [permissions, text]);

  const set = (codes: string[], on: boolean) => {
    const next = new Set(selected);
    for (const code of codes) {
      if (on) next.add(code);
      else next.delete(code);
    }
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-3">
      <SearchInput value={text} onChange={setText} placeholder="Find: refund, stock, price..." />
      <div className="max-h-[26rem] divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-200">
        {!areas.length && <p className="p-4 text-sm text-slate-500">Nothing matches that.</p>}
        {areas.map((area) => {
          const codes = area.things.flatMap((t) => t.actions.map((a) => a.code));
          const on = codes.filter((c) => selected.has(c)).length;
          return (
            <details key={area.name} open={!!text || undefined} className="group">
              <summary className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-slate-50">
                <input
                  type="checkbox"
                  aria-label={`Everything in ${area.name}`}
                  checked={on === codes.length}
                  ref={(el) => {
                    if (el) el.indeterminate = on > 0 && on < codes.length;
                  }}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => set(codes, e.target.checked)}
                />
                <span className="flex-1 font-medium text-slate-900">{area.name}</span>
                <span className="text-[13px] text-slate-500 tabular-nums">{on === codes.length ? "All" : on ? `${on} of ${codes.length}` : "None"}</span>
              </summary>
              <div className="flex flex-col gap-3 px-3 pt-1 pb-4 pl-10">
                {area.things.map((thing) => (
                  <div key={thing.name} className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[10rem_1fr]">
                    <p className="text-sm text-slate-600">{thing.name}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                      {thing.actions.map((a) => (
                        <label key={a.code} className="flex items-center gap-1.5 text-sm text-slate-900" title={a.name}>
                          <input type="checkbox" checked={selected.has(a.code)} onChange={(e) => set([a.code], e.target.checked)} />
                          {statusLabel(a.action)}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}
