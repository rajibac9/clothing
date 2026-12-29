import { salesApi } from "@/api/services/sales";
import { statusLabel } from "@/utils/statusVariant";
import { SearchPicker } from "./SearchPicker";

interface SalesOrderPickerProps {
  value: { id: string; label: string } | null;
  onChange: (order: { id: string; label: string } | null) => void;
  error?: string;
  /** Only orders in these statuses can be picked (a return needs a sold one). */
  statusIn?: string[];
}

export function SalesOrderPicker({ value, onChange, error, statusIn }: SalesOrderPickerProps) {
  return (
    <SearchPicker
      label="Sales order"
      required
      placeholder="Search by number or customer"
      picked={value?.label ?? null}
      source={`sales-orders:${statusIn?.join() ?? ""}`}
      search={async (search) =>
        (await salesApi.list({ search, page_size: 20 })).results
          .filter((o) => !statusIn || statusIn.includes(o.status))
          .slice(0, 8)
          .map((o) => ({ id: o.id, title: `${o.order_number}, ${o.customer_name_snapshot || "Walk-in"}`, note: statusLabel(o.status) }))
      }
      onPick={(o) => onChange(o && { id: o.id, label: o.title })}
      error={error}
    />
  );
}
