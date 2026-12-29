import { useEffect } from "react";

import { Modal } from "@/components/ui/Modal";

import { COMMAND_KEY, isTyping } from "./commandPaletteEvents";

const SHORTCUTS: [string[], string][] = [
  [[COMMAND_KEY, "K"], "Search, open a page, or start something"],
  [["/"], "The same, while not typing"],
  [["↑", "↓"], "Move between the rows of a list"],
  [["Enter"], "Open the row"],
  [["←", "→"], "Move between tabs"],
  [["Esc"], "Close what is open"],
  [["?"], "This list"],
];

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "?" || e.ctrlKey || e.metaKey || isTyping(e.target) || document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      onOpenChange(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onOpenChange]);

  return (
    <Modal open={open} onClose={() => onOpenChange(false)} title="Keyboard shortcuts" size="sm">
      <dl className="flex flex-col gap-2.5 text-sm">
        {SHORTCUTS.map(([keys, does]) => (
          <div key={does} className="flex items-center justify-between gap-4">
            <dt className="flex gap-1">
              {keys.map((k) => (
                <kbd key={k} className="min-w-6 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-center font-sans text-xs text-slate-700">
                  {k}
                </kbd>
              ))}
            </dt>
            <dd className="text-right text-slate-600">{does}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
