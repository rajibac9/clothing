import { useNavigate } from "react-router-dom";

import { suppliersApi } from "@/api/services/customers";
import { Badge } from "@/components/ui/Badge";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import type { Supplier } from "@/types/customers";
import { statusVariant } from "@/utils/statusVariant";

export function SuppliersListPage() {
  const navigate = useNavigate();
  return (
    <ResourceListPage<Supplier>
      title="Suppliers"
      description="Vendors you purchase products from."
      queryKey="suppliers"
      listFn={suppliersApi.list}
      rowKey={(s) => s.id}
      onRowClick={(s) => navigate(`/app/suppliers/${s.id}`)}
      searchPlaceholder="Search by name, code, email..."
      emptyTitle="No suppliers yet"
      columns={[
        { key: "name", header: "Name", render: (s) => <span className="font-medium text-slate-900">{s.name}</span> },
        { key: "code", header: "Code", render: (s) => s.code },
        { key: "supplier_type", header: "Type", render: (s) => <span className="capitalize">{s.supplier_type}</span> },
        { key: "email", header: "Email", render: (s) => s.email || "-" },
        { key: "product_count", header: "Products", render: (s) => s.product_count ?? 0 },
        { key: "status", header: "Status", render: (s) => <Badge status={statusVariant(s.status)}>{s.status}</Badge> },
      ]}
    />
  );
}
