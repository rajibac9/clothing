import { Badge } from "@/components/ui/Badge";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { employeesApi } from "@/api/services/employees";
import type { Employee } from "@/types/employees";
import { statusVariant } from "@/utils/statusVariant";

/** Sensitive fields (compensation, personal documents) live behind
 * their own detail views in the backend and are deliberately NOT
 * surfaced in this list (spec section 30: "do not expose sensitive
 * employee information unnecessarily"). */
export function EmployeesListPage() {
  return (
    <ResourceListPage<Employee>
      title="Employees"
      description="Your team, their roles, and where they work."
      queryKey="employees"
      listFn={employeesApi.list}
      rowKey={(e) => e.id}
      searchPlaceholder="Search by name, employee number..."
      emptyTitle="No employees yet"
      columns={[
        { key: "display_name", header: "Name", render: (e) => <span className="font-medium text-slate-900">{e.display_name || e.full_name}</span> },
        { key: "employee_number", header: "Employee #", render: (e) => e.employee_number },
        { key: "department_name", header: "Department", render: (e) => e.department_name ?? "-" },
        { key: "position_name", header: "Position", render: (e) => e.position_name ?? "-" },
        { key: "branch_name", header: "Branch", render: (e) => e.branch_name ?? "-" },
        { key: "employment_status", header: "Status", render: (e) => <Badge status={statusVariant(e.employment_status)}>{e.employment_status}</Badge> },
      ]}
    />
  );
}
