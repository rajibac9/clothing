import { Banknote, CreditCard, QrCode } from "lucide-react";
import { useState } from "react";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { formatMoney } from "@/utils/format";

export const WAYS_TO_PAY = [
  { value: "cash", label: "Cash", icon: Banknote },
  { value: "card", label: "Card", icon: CreditCard },
  { value: "digital", label: "QR or wallet", icon: QrCode },
] as const;

/** The notes somebody is likely to hand over for this amount. */
export function likelyNotes(total: number): number[] {
  const rounded = [100, 500, 1000].map((note) => Math.ceil(total / note) * note);
  return [...new Set([total, ...rounded])].filter((n) => n > 0).sort((a, b) => a - b);
}

interface PayDialogProps {
  total: string;
  currency: string;
  error: unknown;
  loading: boolean;
  onClose: () => void;
  onPay: (way: string, received: number | null) => void;
}

/** How they pay, and what to give back. Mounted for one sale at a time. */
export function PayDialog({ total, currency, error, loading, onClose, onPay }: PayDialogProps) {
  const [way, setWay] = useState<string>("cash");
  const [received, setReceived] = useState("");
  const due = Number(total);
  const given = way === "cash" && received !== "" && Number.isFinite(Number(received)) ? Number(received) : null;
  const change = given === null ? null : given - due;
  const short = change !== null && change < 0;

  return (
    <Modal
      open
      onClose={onClose}
      title="Take payment"
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Back
          </Button>
          <Button loading={loading} disabled={short} onClick={() => onPay(way, given)}>
            Finish the sale
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {error ? <Alert variant="danger">{friendlyErrorMessage(error)}</Alert> : null}
        <div>
          <p className="text-[13px] text-slate-500">To pay</p>
          <p className="wide text-4xl leading-tight font-semibold text-slate-900">{formatMoney(total, currency)}</p>
        </div>

        <div role="radiogroup" aria-label="How do they pay?" className="grid grid-cols-3 gap-2">
          {WAYS_TO_PAY.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={way === value}
              onClick={() => setWay(value)}
              className={cn(
                "flex min-h-18 flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-3 text-sm font-semibold transition-colors",
                way === value ? "border-brand-600 bg-brand-50 text-brand-700 ring-1 ring-brand-600" : "border-slate-300 text-slate-700 hover:bg-slate-50",
              )}
            >
              <Icon aria-hidden className="h-5 w-5" strokeWidth={1.75} />
              {label}
            </button>
          ))}
        </div>

        {way === "cash" && (
          <div className="flex flex-col gap-3">
            <Input label="Cash they gave you" type="number" min="0" step="1" inputMode="decimal" placeholder="Leave empty if it is exact" value={received} onChange={(e) => setReceived(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              {likelyNotes(due).map((amount) => (
                <Button key={amount} type="button" size="sm" variant="outline" onClick={() => setReceived(String(amount))}>
                  {amount === due ? "Exact" : formatMoney(String(amount), currency)}
                </Button>
              ))}
            </div>
            {change !== null && (
              <p role="status" className="flex items-baseline justify-between border-t border-slate-200 pt-3">
                <span className="text-sm text-slate-600">{short ? "Still to come" : "Give back"}</span>
                <span className={cn("wide text-2xl font-semibold", short ? "text-warning-700" : "text-success-600")}>{formatMoney(String(Math.abs(change)), currency)}</span>
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
