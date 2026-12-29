import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IdCard, Plus, Users } from "lucide-react";
import { useState } from "react";

import { departmentsApi, jobPositionsApi } from "@/api/services/employees";
import { PageHeader } from "@/components/layout/PageHeader";
import { Panel } from "@/components/patterns/Panel";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import { friendlyErrorMessage } from "@/utils/apiError";
import { shortCode } from "@/utils/shortCode";
import { stillUsed } from "@/utils/stillUsed";

const everything = { page_size: 100 };

/** Departments and the jobs in them, side by side: a shop has a handful of each. */
export function OrganizationPage() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [adding, setAdding] = useState<"department" | "job" | null>(null);
  const departments = useQuery({ queryKey: ["departments"], queryFn: () => departmentsApi.list(everything) });
  const jobs = useQuery({ queryKey: ["job-positions"], queryFn: () => jobPositionsApi.list(everything) });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["departments"] });
    void queryClient.invalidateQueries({ queryKey: ["job-positions"] });
  };
  const remove = useMutation({
    mutationFn: ({ what, id }: { what: "department" | "job"; id: string }) => (what === "job" ? jobPositionsApi : departmentsApi).remove(id),
    onSuccess: () => {
      refresh();
      push({ variant: "success", title: "Removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove it", description: friendlyErrorMessage(err) }),
  });

  const departmentRows = departments.data && stillUsed(departments.data.results);
  const jobRows = jobs.data && stillUsed(jobs.data.results);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Departments and jobs" description="What you can choose from when you add an employee." breadcrumbs={[{ label: "Employees", to: "/app/employees" }, { label: "Departments and jobs" }]} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Panel
          title="Departments"
          icon={Users}
          rows={departmentRows}
          empty={{ title: "No departments yet", description: "Shop floor, stock room, online orders." }}
          action={
            <Can code={PERMISSIONS.department.create}>
              <Button size="sm" variant="outline" onClick={() => setAdding("department")}>
                <Plus className="h-4 w-4" /> Add department
              </Button>
            </Can>
          }
        >
          <ul className="divide-y divide-slate-100">
            {departmentRows?.map((d) => (
              <Row key={d.id} name={d.name} note={d.manager_name ? `Led by ${d.manager_name}` : ""} permission={PERMISSIONS.department.delete} onRemove={() => remove.mutate({ what: "department", id: d.id })} />
            ))}
          </ul>
        </Panel>
        <Panel
          title="Jobs"
          icon={IdCard}
          rows={jobRows}
          empty={{ title: "No jobs yet", description: "Cashier, tailor, shop manager." }}
          action={
            <Can code={PERMISSIONS.jobPosition.create}>
              <Button size="sm" variant="outline" onClick={() => setAdding("job")}>
                <Plus className="h-4 w-4" /> Add job
              </Button>
            </Can>
          }
        >
          <ul className="divide-y divide-slate-100">
            {jobRows?.map((p) => (
              <Row key={p.id} name={p.name} note={p.department_name ?? ""} permission={PERMISSIONS.jobPosition.delete} onRemove={() => remove.mutate({ what: "job", id: p.id })} />
            ))}
          </ul>
        </Panel>
      </div>
      {adding && (
        <AddModal
          key={adding}
          what={adding}
          departments={(departmentRows ?? []).map((d) => ({ value: d.id, label: d.name }))}
          onClose={() => setAdding(null)}
          onAdded={() => {
            refresh();
            setAdding(null);
          }}
        />
      )}
    </div>
  );
}

function Row({ name, note, permission, onRemove }: { name: string; note: string; permission: string; onRemove: () => void }) {
  return (
    <li className="flex items-center justify-between gap-4 py-2.5 text-sm">
      <div className="min-w-0">
        <p className="font-medium text-slate-900">{name}</p>
        {note && <p className="text-[13px] text-slate-500">{note}</p>}
      </div>
      <Can code={permission}>
        <RemoveButton what={name} onRemove={onRemove} />
      </Can>
    </li>
  );
}

function AddModal({ what, departments, onClose, onAdded }: { what: "department" | "job"; departments: { value: string; label: string }[]; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [name, setName] = useState("");
  const [department, setDepartment] = useState("");
  const saving = useMutation({
    mutationFn: async () => {
      const row = { name: name.trim(), code: shortCode(name) };
      if (what === "job") await jobPositionsApi.create({ ...row, department_id: department || undefined });
      else await departmentsApi.create(row);
    },
    onSuccess: () => {
      onAdded();
      push({ variant: "success", title: `${name.trim()} added` });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add it", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={what === "job" ? "Add a job" : "Add a department"}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!name.trim()} loading={saving.isPending} onClick={() => saving.mutate()}>
            {what === "job" ? "Add job" : "Add department"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Input label="Name" required placeholder={what === "job" ? "Cashier" : "Shop floor"} value={name} onChange={(e) => setName(e.target.value)} />
        {what === "job" && departments.length > 0 && <Select label="Department" placeholder="No department" options={departments} value={department} onChange={(e) => setDepartment(e.target.value)} />}
      </div>
    </Modal>
  );
}
