import { Amount } from "./Figures";

/** One line of a sum: what it is on the left, how much on the right. The last is `total`. */
export function SumRow({ label, value, total, tone }: { label: string; value: string; total?: boolean; tone?: "good" | "bad" }) {
  if (total) {
    return (
      <div className="mt-1.5 flex items-baseline justify-between gap-4 border-t border-slate-200 pt-3">
        <span className="text-sm font-semibold text-slate-900">{label}</span>
        <span className="wide text-xl font-semibold whitespace-nowrap text-slate-900">
          <Amount>{value}</Amount>
        </span>
      </div>
    );
  }
  return (
    <div className={`flex items-center justify-between gap-4 text-sm ${tone === "good" ? "text-success-700" : tone === "bad" ? "text-danger-600" : "text-slate-600"}`}>
      <span>{label}</span>
      <span className="font-medium whitespace-nowrap">{value}</span>
    </div>
  );
}
