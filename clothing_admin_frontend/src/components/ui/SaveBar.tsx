import { Button } from "./Button";

/** Comes up when something was changed, and stays in sight until it is saved or undone. */
export function SaveBar({ show, saving, onSave, onUndo }: { show: boolean; saving: boolean; onSave: () => void; onUndo: () => void }) {
  if (!show) return null;
  return (
    <div role="region" aria-label="Not saved yet" className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300 bg-raised py-2.5 pr-2.5 pl-4 shadow-pop">
      <p className="text-sm font-medium text-slate-900">Not saved yet</p>
      <div className="flex gap-2">
        <Button type="button" variant="ghost" disabled={saving} onClick={onUndo}>
          Undo
        </Button>
        <Button type="button" loading={saving} onClick={onSave}>
          Save changes
        </Button>
      </div>
    </div>
  );
}
