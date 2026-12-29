import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { employeesApi } from "@/api/services/employees";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import type { Employee } from "@/types/employees";

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
  { value: "terminated", label: "Terminated" },
  { value: "resigned", label: "Resigned" },
  { value: "retired", label: "Retired" },
];

/** Sensitive fields (compensation, personal documents) live behind
 * their own detail views in the backend and are deliberately NOT
 * surfaced in this list (spec section 30: "do not expose sensitive
 * employee information unnecessarily"). */
export function EmployeesListPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useUrlState("status");

  return (
    <ResourceListPage<Employee>
      title="Employees"
      description="Your team, their roles, and where they work."
      queryKey={`employees-${status}`}
      listFn={(params) => employeesApi.list({ ...params, employment_status: status || undefined })}
      rowKey={(e) => e.id}
      onRowClick={(e) => navigate(`/app/employees/${e.id}`)}
      searchPlaceholder="Search by name, employee number..."
      emptyTitle="No employees yet"
      emptyDescription="Add the people who work in the shop. A person who also uses this app gets their own login under Team and roles."
      headerAction={
        <div className="flex items-center gap-2">
          <Can code={PERMISSIONS.department.view}>
            <Button variant="outline" onClick={() => navigate("/app/employees/organization")}>Departments &amp; Positions</Button>
          </Can>
          <Can code={PERMISSIONS.employee.create}>
            <Button onClick={() => navigate("/app/employees/new")}>
              <Plus className="h-4 w-4" /> Add employee
            </Button>
          </Can>
        </div>
      }
      extraFilters={<Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} placeholder="All statuses" className="w-40" />}
      columns={[
        { key: "display_name", header: "Name", render: (e) => <span className="font-medium text-slate-900">{e.display_name || e.full_name}</span> },
        { key: "employee_number", header: "Employee #", render: (e) => e.employee_number },
        { key: "department_name", header: "Department", render: (e) => e.department_name ?? "-" },
        { key: "position_name", header: "Position", render: (e) => e.position_name ?? "-" },
        { key: "branch_name", header: "Branch", render: (e) => e.branch_name ?? "-" },
        { key: "employment_status", header: "Status", render: (e) => <StatusBadge value={e.employment_status} /> },
      ]}
    />
  );
}
