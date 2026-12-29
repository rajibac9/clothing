import { cn } from "@/utils/cn";

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  /** The row already says it: only a screen reader hears the label. */
  hideLabel?: boolean;
  description?: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, hideLabel, description, disabled }: SwitchProps) {
  return (
    <label className={"flex items-center justify-between gap-4 py-2"}>
      <span className={cn(hideLabel && "sr-only")}>
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        {description && <span className="block text-[13px] leading-snug text-slate-500">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors",
          checked ? "bg-primary" : "bg-slate-300",
          disabled && "opacity-50",
        )}
      >
        <span
          className={cn(
            "absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform",
            checked ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        />
      </button>
    </label>
  );
}
