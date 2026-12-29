import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";

import { departmentsApi, jobPositionsApi } from "@/api/services/employees";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { friendlyErrorMessage } from "@/utils/apiError";
import { stillUsed } from "@/utils/stillUsed";

export function OrganizationPage() {
  const [tab, setTab] = useUrlState("tab", "departments", "list");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Departments & Positions" breadcrumbs={[{ label: "Employees", to: "/app/employees" }, { label: "Organization" }]} />
      <Tabs items={[{ key: "departments", label: "Departments" }, { key: "positions", label: "Positions" }]} active={tab} onChange={setTab} />
      {tab === "departments" ? <DepartmentsPanel /> : <PositionsPanel />}
    </div>
  );
}

function DepartmentsPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");

  const { data, isLoading } = useQuery({ queryKey: ["departments"], queryFn: () => departmentsApi.list({ page_size: 100 }) });

  const create = useMutation({
    mutationFn: () => departmentsApi.create({ name, code }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["departments"] });
      push({ variant: "success", title: "Department created" });
      setModalOpen(false);
      setName("");
      setCode("");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create department", description: friendlyErrorMessage(err) }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => departmentsApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["departments"] });
      push({ variant: "success", title: "Department removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove department", description: friendlyErrorMessage(err) }),
  });

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        <div className="flex justify-end">
          <Can code={PERMISSIONS.department.create}><Button size="sm" onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Department</Button></Can>
        </div>
        {isLoading ? (
          <TableSkeleton cols={3} />
        ) : !stillUsed(data?.results).length ? (
          <NoneYet>No departments yet.</NoneYet>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-400"><tr><th className="py-1.5">Name</th><th className="py-1.5">Manager</th><th className="py-1.5" /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {stillUsed(data?.results).map((d) => (
                <tr key={d.id}>
                  <td className="py-1.5 font-medium text-slate-900">{d.name} <span className="ml-1 text-xs text-slate-400">{d.code}</span></td>
                  <td className="py-1.5">{d.manager_name ?? "-"}</td>
                  <td className="py-1.5 text-right">
                    <Can code={PERMISSIONS.department.delete}>
                      <RemoveButton what={d.name} onRemove={() => remove.mutate(d.id)} />
                    </Can>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Department" footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!name || !code} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}>
        <div className="flex flex-col gap-4">
          <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Code" required value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
      </Modal>
    </Card>
  );
}

function PositionsPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [departmentId, setDepartmentId] = useState("");

  const { data: departments } = useQuery({ queryKey: ["departments", "options"], queryFn: () => departmentsApi.list({ page_size: 100 }) });
  const { data, isLoading } = useQuery({ queryKey: ["job-positions"], queryFn: () => jobPositionsApi.list({ page_size: 100 }) });

  const create = useMutation({
    mutationFn: () => jobPositionsApi.create({ name, code, department_id: departmentId || undefined }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["job-positions"] });
      push({ variant: "success", title: "Position created" });
      setModalOpen(false);
      setName("");
      setCode("");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create position", description: friendlyErrorMessage(err) }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => jobPositionsApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["job-positions"] });
      push({ variant: "success", title: "Position removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove position", description: friendlyErrorMessage(err) }),
  });

  const departmentOptions = stillUsed(departments?.results).map((d) => ({ value: d.id, label: d.name }));

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        <div className="flex justify-end">
          <Can code={PERMISSIONS.jobPosition.create}><Button size="sm" onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Position</Button></Can>
        </div>
        {isLoading ? (
          <TableSkeleton cols={3} />
        ) : !stillUsed(data?.results).length ? (
          <NoneYet>No positions yet.</NoneYet>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-400"><tr><th className="py-1.5">Name</th><th className="py-1.5">Department</th><th className="py-1.5" /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {stillUsed(data?.results).map((p) => (
                <tr key={p.id}>
                  <td className="py-1.5 font-medium text-slate-900">{p.name} <span className="ml-1 text-xs text-slate-400">{p.code}</span></td>
                  <td className="py-1.5">{p.department_name ?? "-"}</td>
                  <td className="py-1.5 text-right">
                    <Can code={PERMISSIONS.jobPosition.delete}>
                      <RemoveButton what={p.name} onRemove={() => remove.mutate(p.id)} />
                    </Can>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Position" footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!name || !code} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}>
        <div className="flex flex-col gap-4">
          <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Code" required value={code} onChange={(e) => setCode(e.target.value)} />
          <Select label="Department" placeholder="No department" options={departmentOptions} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} />
        </div>
      </Modal>
    </Card>
  );
}
