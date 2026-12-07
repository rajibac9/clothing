import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

import { cn } from "@/utils/cn";

interface FieldWrapperProps {
  label?: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}

/** Wraps any input with a label, helper description, and error message --
 * spec section 43's "clear labels / helpful descriptions / error state"
 * applied consistently everywhere instead of hand-rolled per form. */
export function FieldWrapper({ label, htmlFor, error, hint, required, children }: FieldWrapperProps) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={htmlFor} className="text-sm font-medium text-slate-700">
          {label}
          {required && <span className="text-danger-500"> *</span>}
        </label>
      )}
      {children}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs text-danger-600">
          {error}
        </p>
      )}
    </div>
  );
}

const baseInputClasses =
  "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-brand-500 disabled:bg-slate-100 disabled:text-slate-400";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

/**
 * Every caller in this app writes `<Input label="Name" {...register("name")} />`
 * -- react-hook-form's `register()` sets `name`/`onChange`/`onBlur`/`ref`,
 * but never `id`. Without one, the `<label>` FieldWrapper renders has no
 * `htmlFor` to point at, so a screen reader can't associate the two and
 * clicking the label text doesn't focus the field -- a real accessibility
 * gap (spec section 53), not just a testing inconvenience. `useId()` is
 * the correct fallback (unique, deterministic, no risk of a collision an
 * caller-supplied slug could have) whenever an explicit `id` isn't given.
 */
function useFieldId(id: string | undefined): string {
  const generated = useId();
  return id ?? generated;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, required, className, id, ...props }, ref) => {
    const fieldId = useFieldId(id);
    return (
      <FieldWrapper label={label} htmlFor={fieldId} error={error} hint={hint} required={required}>
        <input
          ref={ref}
          id={fieldId}
          aria-invalid={!!error}
          className={cn(baseInputClasses, error && "border-danger-500", className)}
          {...props}
        />
      </FieldWrapper>
    );
  },
);
Input.displayName = "Input";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, hint, required, className, id, ...props }, ref) => {
    const fieldId = useFieldId(id);
    return (
      <FieldWrapper label={label} htmlFor={fieldId} error={error} hint={hint} required={required}>
        <textarea
          ref={ref}
          id={fieldId}
          aria-invalid={!!error}
          className={cn(baseInputClasses, "h-auto min-h-24 py-2", error && "border-danger-500", className)}
          {...props}
        />
      </FieldWrapper>
    );
  },
);
Textarea.displayName = "Textarea";

interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  options: SelectOption[];
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, hint, required, className, id, options, placeholder, ...props }, ref) => {
    const fieldId = useFieldId(id);
    return (
      <FieldWrapper label={label} htmlFor={fieldId} error={error} hint={hint} required={required}>
        <select
          ref={ref}
          id={fieldId}
          aria-invalid={!!error}
          className={cn(baseInputClasses, "appearance-none", error && "border-danger-500", className)}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </FieldWrapper>
    );
  },
);
Select.displayName = "Select";
