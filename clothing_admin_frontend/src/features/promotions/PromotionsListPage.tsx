import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { promotionsApi } from "@/api/services/promotions";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import type { Promotion } from "@/types/promotions";
import { formatMoney } from "@/utils/format";

const STATUS_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "scheduled", label: "Scheduled" },
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "expired", label: "Expired" },
  { value: "archived", label: "Archived" },
];

export function PromotionsListPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useUrlState("status");

  return (
    <ResourceListPage<Promotion>
      title="Promotions"
      description="Discounts and codes, and when they run."
      queryKey={`promotions-${status}`}
      listFn={(params) => promotionsApi.list({ ...params, status: status || undefined })}
      rowKey={(p) => p.id}
      onRowClick={(p) => navigate(`/app/promotions/${p.id}`)}
      emptyTitle="No promotions yet"
      emptyDescription="A code like DASHAIN10, or a price that drops by itself between two dates."
      headerAction={
        <Can code={PERMISSIONS.promotion.create}>
          <Button onClick={() => navigate("/app/promotions/new")}>
            <Plus className="h-4 w-4" /> New promotion
          </Button>
        </Can>
      }
      extraFilters={<Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} placeholder="All statuses" className="w-40" />}
      columns={[
        { key: "name", header: "Name", render: (p) => <span className="font-medium text-slate-900">{p.name}</span> },
        { key: "code", header: "Code", render: (p) => p.code || "-" },
        { key: "promotion_type", header: "Type", render: (p) => <span className="capitalize">{p.promotion_type.replace(/_/g, " ")}</span> },
        { key: "value", header: "Value", numeric: true, render: (p) => (p.percentage ? `${p.percentage}%` : p.fixed_amount ? formatMoney(p.fixed_amount, p.currency) : "-") },
        { key: "usage_count", header: "Used", numeric: true, render: (p) => `${p.usage_count}${p.usage_limit ? ` / ${p.usage_limit}` : ""}` },
        { key: "status", header: "Status", render: (p) => <StatusBadge value={p.status} /> },
      ]}
    />
  );
}
