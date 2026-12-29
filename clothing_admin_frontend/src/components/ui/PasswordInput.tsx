import { forwardRef, useState, type ComponentPropsWithoutRef } from "react";
import { Eye, EyeOff } from "lucide-react";

import { Input } from "./Field";

/** A password that can be looked at while it is typed. */
export const PasswordInput = forwardRef<HTMLInputElement, ComponentPropsWithoutRef<typeof Input>>((props, ref) => {
  const [seen, setSeen] = useState(false);
  const Icon = seen ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input ref={ref} {...props} type={seen ? "text" : "password"} className="pr-11" />
      {/* 25px down is the field itself: the label is above it, a hint or a mistake below. */}
      <button type="button" aria-label={seen ? "Hide what I typed" : "Show what I typed"} onClick={() => setSeen(!seen)} className="absolute top-[1.6875rem] right-0 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:text-slate-900">
        <Icon className="h-4 w-4" />
      </button>
    </div>
  );
});
PasswordInput.displayName = "PasswordInput";
