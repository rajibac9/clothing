import { suppliersApi } from "@/api/services/customers";
import { SearchPicker } from "./SearchPicker";

interface SupplierPickerProps {
  value: { id: string; name: string } | null;
  onChange: (supplier: { id: string; name: string } | null) => void;
  error?: string;
}

export function SupplierPicker({ value, onChange, error }: SupplierPickerProps) {
  return (
    <SearchPicker
      label="Supplier"
      required
      placeholder="Search by name or code..."
      picked={value?.name ?? null}
      source="suppliers"
      search={async (search) => (await suppliersApi.list({ search, page_size: 8 })).results.map((s) => ({ id: s.id, title: s.name, note: s.code }))}
      onPick={(s) => onChange(s && { id: s.id, name: s.title })}
      none="No supplier matches that. Add them under Suppliers first."
      error={error}
    />
  );
}
