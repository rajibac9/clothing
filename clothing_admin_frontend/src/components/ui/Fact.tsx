/** One thing known about a record: what it is, and its value. */
export function Fact({ label, value }: { label: string; value: string }) {
  const missing = !value || value === "-" || value === "—";
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-slate-500">{label}</p>
      <p className={missing ? "mt-0.5 text-sm text-slate-400" : "mt-0.5 text-sm font-medium break-words text-slate-900"}>{missing ? "Not set" : value}</p>
    </div>
  );
}
