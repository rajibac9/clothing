import { customersApi } from "@/api/services/customers";
import { SearchPicker } from "./SearchPicker";

interface CustomerPickerProps {
  label?: string;
  value: { id: string; name: string } | null;
  onChange: (customer: { id: string; name: string } | null) => void;
  error?: string;
  hint?: string;
}

/** Nobody picked is a good answer here: somebody who walked in. */
export function CustomerPicker({ label = "Customer", value, onChange, error, hint = "Empty means a walk-in customer" }: CustomerPickerProps) {
  return (
    <SearchPicker
      label={label}
      placeholder="Search by name, phone, or customer #..."
      picked={value?.name ?? null}
      source="customers"
      search={async (search) =>
        (await customersApi.list({ search, page_size: 8 })).results.map((c) => ({ id: c.id, title: c.display_name, note: [c.customer_number, c.phone].filter(Boolean).join(" · ") }))
      }
      onPick={(c) => onChange(c && { id: c.id, name: c.title })}
      none="Nobody matches that. Add them under Customers first."
      error={error}
      hint={hint}
    />
  );
}
