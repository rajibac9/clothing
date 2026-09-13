import { useNavigate } from "react-router-dom";

import { customersApi } from "@/api/services/customers";
import { Badge } from "@/components/ui/Badge";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import type { Customer } from "@/types/customers";
import { statusVariant } from "@/utils/statusVariant";

export function CustomersListPage() {
  const navigate = useNavigate();
  return (
    <ResourceListPage<Customer>
      title="Customers"
      description="Everyone who has bought from your business."
      queryKey="customers"
      listFn={customersApi.list}
      rowKey={(c) => c.id}
      onRowClick={(c) => navigate(`/app/customers/${c.id}`)}
      searchPlaceholder="Search by name, email, phone..."
      emptyTitle="No customers yet"
      emptyDescription="Customers are added automatically from sales, or you can add one directly."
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
