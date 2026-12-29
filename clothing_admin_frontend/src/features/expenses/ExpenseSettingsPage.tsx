import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { expenseCategoriesApi, expensePayeesApi, recurringExpensesApi } from "@/api/services/expenses";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney } from "@/utils/format";

export function ExpenseSettingsPage() {
  const [tab, setTab] = useState("categories");
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Categories & Payees" breadcrumbs={[{ label: "Expenses", to: "/app/expenses" }, { label: "Settings" }]} />
      <Tabs items={[{ key: "categories", label: "Categories" }, { key: "payees", label: "Payees" }, { key: "recurring", label: "Recurring" }]} active={tab} onChange={setTab} />
      {tab === "categories" && <CategoriesPanel />}
      {tab === "payees" && <PayeesPanel />}
      {tab === "recurring" && <RecurringPanel />}
    </div>
  );
}

function CategoriesPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");

  const { data, isLoading } = useQuery({ queryKey: ["expense-categories"], queryFn: () => expenseCategoriesApi.list({ page_size: 100 }) });
  const create = useMutation({
    mutationFn: () => expenseCategoriesApi.create({ name, code }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["expense-categories"] }); push({ variant: "success", title: "Category created" }); setModalOpen(false); setName(""); setCode(""); },
    onError: (err) => push({ variant: "error", title: "Couldn't create category", description: friendlyErrorMessage(err) }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => expenseCategoriesApi.remove(id),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["expense-categories"] }); push({ variant: "success", title: "Category removed" }); },
    onError: (err) => push({ variant: "error", title: "Couldn't remove category", description: friendlyErrorMessage(err) }),
  });

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        <div className="flex justify-end"><Can code={PERMISSIONS.expenseCategory.create}><Button size="sm" onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Category</Button></Can></div>
        {isLoading ? <TableSkeleton cols={2} /> : !data?.results.length ? <p className="py-6 text-center text-sm text-slate-500">No categories yet.</p> : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400"><tr><th className="py-1.5">Name</th><th className="py-1.5" /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.results.map((c) => (
                <tr key={c.id}>
                  <td className="py-1.5 font-medium text-slate-900">{c.name} <span className="ml-1 text-xs text-slate-400">{c.code}</span></td>
                  <td className="py-1.5 text-right"><Can code={PERMISSIONS.expenseCategory.delete}><button type="button" onClick={() => remove.mutate(c.id)} className="text-slate-400 hover:text-danger-600"><Trash2 className="h-4 w-4" /></button></Can></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Expense Category" footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!name || !code} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}>
        <div className="flex flex-col gap-4">
          <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Code" required value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
      </Modal>
    </Card>
  );
}

function PayeesPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");

  const { data, isLoading } = useQuery({ queryKey: ["expense-payees"], queryFn: () => expensePayeesApi.list({ page_size: 100 }) });
  const create = useMutation({
    mutationFn: () => expensePayeesApi.create({ name }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["expense-payees"] }); push({ variant: "success", title: "Payee created" }); setModalOpen(false); setName(""); },
    onError: (err) => push({ variant: "error", title: "Couldn't create payee", description: friendlyErrorMessage(err) }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => expensePayeesApi.remove(id),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["expense-payees"] }); push({ variant: "success", title: "Payee removed" }); },
    onError: (err) => push({ variant: "error", title: "Couldn't remove payee", description: friendlyErrorMessage(err) }),
  });

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        <div className="flex justify-end"><Can code={PERMISSIONS.expensePayee.create}><Button size="sm" onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Payee</Button></Can></div>
        {isLoading ? <TableSkeleton cols={3} /> : !data?.results.length ? <p className="py-6 text-center text-sm text-slate-500">No payees yet.</p> : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400"><tr><th className="py-1.5">Name</th><th className="py-1.5">Type</th><th className="py-1.5" /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.results.map((p) => (
                <tr key={p.id}>
                  <td className="py-1.5 font-medium text-slate-900">{p.name}</td>
                  <td className="py-1.5 capitalize">{p.payee_type}</td>
                  <td className="py-1.5 text-right"><Can code={PERMISSIONS.expensePayee.delete}><button type="button" onClick={() => remove.mutate(p.id)} className="text-slate-400 hover:text-danger-600"><Trash2 className="h-4 w-4" /></button></Can></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Payee" footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!name} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}>
        <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
      </Modal>
    </Card>
  );
}

function RecurringPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [subtotal, setSubtotal] = useState("");
  const [frequency, setFrequency] = useState("monthly");
  const [startDate, setStartDate] = useState("");

  const { data: categories } = useQuery({ queryKey: ["expense-categories", "options"], queryFn: () => expenseCategoriesApi.list({ page_size: 100 }) });
  const { data, isLoading } = useQuery({ queryKey: ["recurring-expenses"], queryFn: () => recurringExpensesApi.list({ page_size: 100 }) });

  const create = useMutation({
    mutationFn: () => recurringExpensesApi.create({ category_id: categoryId, currency: "NPR", subtotal, frequency, start_date: startDate }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["recurring-expenses"] }); push({ variant: "success", title: "Template created" }); setModalOpen(false); },
    onError: (err) => push({ variant: "error", title: "Couldn't create template", description: friendlyErrorMessage(err) }),
  });

  const generate = useMutation({
    mutationFn: (id: string) => recurringExpensesApi.generate(id),
    onSuccess: (expense) => { void queryClient.invalidateQueries({ queryKey: ["recurring-expenses"] }); push({ variant: "success", title: "Expense generated", description: expense.expense_number }); },
    onError: (err) => push({ variant: "error", title: "Couldn't generate expense", description: friendlyErrorMessage(err) }),
  });

  const categoryOptions = (categories?.results ?? []).map((c) => ({ value: c.id, label: c.name }));

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        <div className="flex justify-end"><Can code={PERMISSIONS.recurringExpense.create}><Button size="sm" onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Template</Button></Can></div>
        {isLoading ? <TableSkeleton cols={5} /> : !data?.results.length ? <p className="py-6 text-center text-sm text-slate-500">No recurring expense templates yet.</p> : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400"><tr><th className="py-1.5">Category</th><th className="py-1.5">Amount</th><th className="py-1.5">Frequency</th><th className="py-1.5">Next Run</th><th className="py-1.5">Status</th><th className="py-1.5" /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.results.map((t) => (
                <tr key={t.id}>
                  <td className="py-1.5 font-medium text-slate-900">{t.category_name}</td>
                  <td className="py-1.5">{formatMoney(t.subtotal, t.currency)}</td>
                  <td className="py-1.5 capitalize">{t.frequency}</td>
                  <td className="py-1.5">{formatDate(t.next_run_date)}</td>
                  <td className="py-1.5"><Badge status={t.is_active ? "success" : "neutral"}>{t.is_active ? "Active" : "Inactive"}</Badge></td>
                  <td className="py-1.5 text-right">
                    <Can code={PERMISSIONS.recurringExpense.generate}>
                      <button type="button" onClick={() => generate.mutate(t.id)} className="text-xs font-medium text-brand-600 hover:underline">Generate Now</button>
                    </Can>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Recurring Expense Template"
        footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!categoryId || !subtotal || !startDate} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}
      >
        <div className="flex flex-col gap-4">
          <Select label="Category" required placeholder="Select category" options={categoryOptions} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} />
          <Input label="Amount" type="number" step="0.01" required value={subtotal} onChange={(e) => setSubtotal(e.target.value)} />
          <Select label="Frequency" options={[{ value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }, { value: "quarterly", label: "Quarterly" }, { value: "yearly", label: "Yearly" }]} value={frequency} onChange={(e) => setFrequency(e.target.value)} />
          <Input label="Start Date" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>
      </Modal>
    </Card>
  );
}
