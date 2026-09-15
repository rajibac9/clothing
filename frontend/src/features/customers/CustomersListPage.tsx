import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { customersApi } from "@/api/services/customers";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import type { Customer } from "@/types/customers";
import { statusVariant } from "@/utils/statusVariant";

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "suspended", label: "Suspended" },
  { value: "archived", label: "Archived" },
];

export function CustomersListPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState("");

  return (
    <ResourceListPage<Customer>
      title="Customers"
      description="Everyone who has bought from your business."
      queryKey={`customers-${status}`}
      listFn={(params) => customersApi.list({ ...params, status: status || undefined })}
      rowKey={(c) => c.id}
      onRowClick={(c) => navigate(`/app/customers/${c.id}`)}
      searchPlaceholder="Search by name, email, phone..."
      emptyTitle="No customers yet"
      emptyDescription="Customers are added automatically from sales, or you can add one directly."
      headerAction={
        <div className="flex items-center gap-2">
          <Can code={PERMISSIONS.customerGroup.view}>
            <Button variant="outline" onClick={() => navigate("/app/customers/groups")}>Groups</Button>
          </Can>
          <Can code={PERMISSIONS.customer.create}>
            <Button onClick={() => navigate("/app/customers/new")}>
              <Plus className="h-4 w-4" /> Add Customer
            </Button>
          </Can>
        </div>
      }
      extraFilters={<Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} placeholder="All statuses" className="w-40" />}
      columns={[
        { key: "display_name", header: "Name", render: (c) => <span className="font-medium text-slate-900">{c.display_name}</span> },
        { key: "customer_number", header: "Customer #", render: (c) => c.customer_number },
        { key: "email", header: "Email", render: (c) => c.email || "-" },
        { key: "phone", header: "Phone", render: (c) => c.phone || c.mobile_phone || "-" },
        { key: "customer_group_name", header: "Group", render: (c) => c.customer_group_name ?? "-" },
        { key: "status", header: "Status", render: (c) => <Badge status={statusVariant(c.status)}>{c.status}</Badge> },
      ]}
    />
  );
}
