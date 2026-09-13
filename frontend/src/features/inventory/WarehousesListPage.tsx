import { Badge } from "@/components/ui/Badge";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { warehousesApi } from "@/api/services/org";
import type { Warehouse } from "@/types/org";

export function WarehousesListPage() {
  return (
    <ResourceListPage<Warehouse>
      title="Warehouses"
      description="Every stock-holding location in your business."
      queryKey="warehouses"
      listFn={warehousesApi.list}
      rowKey={(w) => w.id}
      searchPlaceholder="Search warehouses..."
      emptyTitle="No warehouses yet"
      columns={[
        { key: "name", header: "Name", render: (w) => <span className="font-medium text-slate-900">{w.name}</span> },
        { key: "code", header: "Code", render: (w) => w.code },
        { key: "warehouse_type", header: "Type", render: (w) => <span className="capitalize">{w.warehouse_type}</span> },
        { key: "city", header: "City", render: (w) => w.city || "-" },
        {
          key: "is_default",
          header: "Default",
          render: (w) => (w.is_default ? <Badge status="info">Default</Badge> : null),
        },
        {
          key: "is_active",
          header: "Status",
          render: (w) => <Badge status={w.is_active ? "success" : "neutral"}>{w.is_active ? "Active" : "Inactive"}</Badge>,
        },
      ]}
    />
  );
}
