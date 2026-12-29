import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { FieldWrapper } from "@/components/ui/Field";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

export interface Found {
  id: string;
  title: string;
  /** What tells two of the same name apart. */
  note?: string;
}

interface SearchPickerProps {
  label: string;
  placeholder: string;
  /** The title of what is picked now, or nothing. */
  picked: string | null;
  /** Names the list in the cache. */
  source: string;
  search: (text: string) => Promise<Found[]>;
  onPick: (found: Found | null) => void;
  none?: string;
  required?: boolean;
  error?: string;
  hint?: string;
}

/** Finds one record on the server: the latest few on a click, the matching ones
 * while typing, and it says so when nothing matches. */
export function SearchPicker({ label, placeholder, picked, source, search, onPick, none = "Nothing matches that.", required, error, hint }: SearchPickerProps) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const asked = useDebouncedValue(text.trim(), 250);
  const { data, isFetching, isError } = useQuery({ queryKey: ["picker", source, asked], queryFn: () => search(asked), enabled: open });

  if (picked) {
    return (
      <FieldWrapper label={label} error={error} required={required}>
        <div className="flex h-10 items-center justify-between gap-2 rounded-lg border border-slate-300 pr-1 pl-3">
          <span className="truncate text-sm font-medium text-slate-900">{picked}</span>
          <Button type="button" size="sm" variant="ghost" onClick={() => onPick(null)}>
            Change
          </Button>
        </div>
      </FieldWrapper>
    );
  }

  return (
    <FieldWrapper label={label} error={error} hint={hint} required={required}>
      <div
        className="relative"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      >
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          aria-label={label}
          autoComplete="off"
          value={text}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="h-10 w-full pr-3 pl-9"
        />
        {open && (
          <div className="absolute z-30 mt-1.5 max-h-80 w-full overflow-y-auto rounded-xl border border-slate-200 bg-raised p-1 shadow-pop">
            {!data?.length ? (
              <p className="px-3 py-2.5 text-sm text-slate-500">{isError ? "This didn't load." : isFetching ? "Looking..." : asked ? none : "None yet."}</p>
            ) : (
              data.map((found) => (
                <button
                  key={found.id}
                  type="button"
                  onClick={() => {
                    onPick(found);
                    setText("");
                    setOpen(false);
                  }}
                  className="flex w-full flex-col items-start rounded-lg px-2.5 py-2 text-left hover:bg-slate-100"
                >
                  <span className="text-sm font-medium text-slate-900">{found.title}</span>
                  {found.note && <span className="text-[13px] text-slate-500">{found.note}</span>}
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </FieldWrapper>
  );
}
