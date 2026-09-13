import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { suppliersApi } from "@/api/services/customers";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { statusVariant } from "@/utils/statusVariant";

export function SupplierDetailPage() {
  const { id } = useParams();
  const { data: supplier, isLoading } = useQuery({ queryKey: ["suppliers", id], queryFn: () => suppliersApi.get(id!) });

  if (isLoading || !supplier) return <FullPageSpinner />;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={supplier.name}
        breadcrumbs={[{ label: "Suppliers", to: "/app/suppliers" }, { label: supplier.name }]}
        action={<Badge status={statusVariant(supplier.status)}>{supplier.status}</Badge>}
      />
      <Card>
        <CardHeader title="Details" />
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Field label="Code" value={supplier.code} />
          <Field label="Type" value={supplier.supplier_type} />
          <Field label="Email" value={supplier.email || "-"} />
          <Field label="Phone" value={supplier.phone || "-"} />
          <Field label="Website" value={supplier.website || "-"} />
          <Field label="Products Supplied" value={String(supplier.product_count ?? 0)} />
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
