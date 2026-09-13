import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { customersApi } from "@/api/services/customers";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { statusVariant } from "@/utils/statusVariant";

export function CustomerDetailPage() {
  const { id } = useParams();
  const { data: customer, isLoading } = useQuery({ queryKey: ["customers", id], queryFn: () => customersApi.get(id!) });

  if (isLoading || !customer) return <FullPageSpinner />;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={customer.display_name}
        breadcrumbs={[{ label: "Customers", to: "/app/customers" }, { label: customer.display_name }]}
        action={<Badge status={statusVariant(customer.status)}>{customer.status}</Badge>}
      />
      <Card>
        <CardHeader title="Contact" />
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Field label="Customer #" value={customer.customer_number} />
          <Field label="Email" value={customer.email || "-"} />
          <Field label="Phone" value={customer.phone || customer.mobile_phone || "-"} />
          <Field label="Type" value={customer.customer_type} />
          <Field label="Group" value={customer.customer_group_name ?? "-"} />
        </CardBody>
      </Card>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-sm text-slate-800">{value}</p>
    </div>
  );
}
