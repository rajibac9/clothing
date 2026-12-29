import { Trash2 } from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "./ConfirmDialog";

/** A bin that asks first. `what` names the thing: "Remove the address Home?" */
export function RemoveButton({ what, onRemove }: { what: string; onRemove: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" aria-label={`Remove ${what}`} title="Remove" onClick={() => setAsking(true)} className="rounded p-1 text-slate-400 hover:bg-danger-50 hover:text-danger-600">
        <Trash2 className="h-4 w-4" />
      </button>
      <ConfirmDialog
        open={asking}
        title={`Remove ${what}?`}
        description="It will no longer be shown here."
        confirmLabel="Remove"
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          onRemove();
        }}
      />
    </>
  );
}
