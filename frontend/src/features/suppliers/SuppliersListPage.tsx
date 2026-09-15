import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { suppliersApi } from "@/api/services/customers";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import type { Supplier } from "@/types/customers";
import { statusVariant } from "@/utils/statusVariant";

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "suspended", label: "Suspended" },
  { value: "archived", label: "Archived" },
];

export function SuppliersListPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState("");

  return (
    <ResourceListPage<Supplier>
      title="Suppliers"
      description="Vendors you purchase products from."
      queryKey={`suppliers-${status}`}
      listFn={(params) => suppliersApi.list({ ...params, status: status || undefined })}
      rowKey={(s) => s.id}
      onRowClick={(s) => navigate(`/app/suppliers/${s.id}`)}
      searchPlaceholder="Search by name, code, email..."
      emptyTitle="No suppliers yet"
      emptyDescription="Add your first supplier to start creating purchase orders."
      headerAction={
        <Can code={PERMISSIONS.supplier.create}>
          <Button onClick={() => navigate("/app/suppliers/new")}>
            <Plus className="h-4 w-4" /> Add Supplier
          </Button>
        </Can>
      }
      extraFilters={<Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} placeholder="All statuses" className="w-40" />}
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
