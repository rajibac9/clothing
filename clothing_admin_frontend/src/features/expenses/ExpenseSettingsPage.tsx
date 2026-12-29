import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Plus, Tags, Users } from "lucide-react";
import { useState } from "react";

import { expenseCategoriesApi, expensePayeesApi, recurringExpensesApi } from "@/api/services/expenses";
import { PageHeader } from "@/components/layout/PageHeader";
import { AddByName } from "@/components/patterns/AddByName";
import { Panel } from "@/components/patterns/Panel";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { Can } from "@/permissions/Can";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney } from "@/utils/format";
import { shortCode } from "@/utils/shortCode";
import { statusLabel } from "@/utils/statusVariant";
import { stillUsed } from "@/utils/stillUsed";

const everything = { page_size: 100 };
const EVERY: Record<string, string> = { weekly: "Every week", monthly: "Every month", quarterly: "Every 3 months", yearly: "Every year" };

export function ExpenseSettingsPage() {
  const [tab, setTab] = useUrlState("tab", "categories", "list");
  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <PageHeader title="Expense lists" description="What you can choose from when you write down an expense." breadcrumbs={[{ label: "Expenses", to: "/app/expenses" }, { label: "Lists" }]} />
      <Tabs
        items={[
          { key: "categories", label: "Categories" },
          { key: "payees", label: "Who you pay" },
          { key: "recurring", label: "Rent and other regular bills" },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === "categories" && (
        <Names
          title="Categories"
          icon={Tags}
          source="expense-categories"
          api={expenseCategoriesApi}
          create={(name) => expenseCategoriesApi.create({ name, code: shortCode(name) })}
          permission={PERMISSIONS.expenseCategory}
          add={{ button: "Add category", title: "Add a category", placeholder: "Rent" }}
          empty={{ title: "No categories yet", description: "Rent, electricity, tea and snacks." }}
        />
      )}
      {tab === "payees" && (
        <Names
          title="Who you pay"
          icon={Users}
          source="expense-payees"
          api={expensePayeesApi}
          create={(name) => expensePayeesApi.create({ name })}
          permission={PERMISSIONS.expensePayee}
          add={{ button: "Add payee", title: "Add somebody you pay", placeholder: "The landlord" }}
          empty={{ title: "Nobody yet", description: "The landlord, the electricity office, the cleaner." }}
        />
      )}
      {tab === "recurring" && <RegularBills />}
    </div>
  );
}

interface NameRow {
  id: string;
  name: string;
  is_active?: boolean;
  payee_type?: string;
}

interface NamesProps {
  title: string;
  icon: typeof Tags;
  source: string;
  api: { list: (params: typeof everything) => Promise<{ results: NameRow[] }>; remove: (id: string) => Promise<unknown> };
  create: (name: string) => Promise<unknown>;
  permission: { create: string; delete: string };
  add: { button: string; title: string; placeholder: string };
  empty: { title: string; description: string };
}

/** A list of names: add one, take one away. */
function Names({ title, icon, source, api, create, permission, add, empty }: NamesProps) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [adding, setAdding] = useState(false);
  const { data } = useQuery({ queryKey: [source], queryFn: () => api.list(everything) });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: [source] });
  const rows = data && stillUsed(data.results);
  const remove = useMutation({
    mutationFn: (id: string) => api.remove(id),
    onSuccess: () => {
      refresh();
      push({ variant: "success", title: "Removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove it", description: friendlyErrorMessage(err) }),
  });

  return (
    <>
      <Panel
        title={title}
        icon={icon}
        rows={rows}
        empty={empty}
        action={
          <Can code={permission.create}>
            <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" /> {add.button}
            </Button>
          </Can>
        }
      >
        <ul className="divide-y divide-slate-100">
          {rows?.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-4 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-slate-900">{r.name}</p>
                {r.payee_type && r.payee_type !== "other" && <p className="text-[13px] text-slate-500">{statusLabel(r.payee_type)}</p>}
              </div>
              <Can code={permission.delete}>
                <RemoveButton what={r.name} onRemove={() => remove.mutate(r.id)} />
              </Can>
            </li>
          ))}
        </ul>
      </Panel>
      {adding && (
        <AddByName
          title={add.title}
          placeholder={add.placeholder}
          save={create}
          onClose={() => setAdding(false)}
          onAdded={() => {
            refresh();
            setAdding(false);
          }}
        />
      )}
    </>
  );
}

function RegularBills() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [adding, setAdding] = useState(false);
  const { data } = useQuery({ queryKey: ["recurring-expenses"], queryFn: () => recurringExpensesApi.list(everything) });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["recurring-expenses"] });
  const write = useMutation({
    mutationFn: (id: string) => recurringExpensesApi.generate(id),
    onSuccess: (expense) => {
      refresh();
      void queryClient.invalidateQueries({ queryKey: ["expenses"] });
      push({ variant: "success", title: "Expense written down", description: expense.expense_number });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't write it down", description: friendlyErrorMessage(err) }),
  });

  return (
    <>
      <Panel
        title="Regular bills"
        description="When one is due, press the button and it becomes an expense. Nothing is written by itself."
        icon={CalendarClock}
        rows={data?.results}
        empty={{ title: "No regular bills yet", description: "Rent, internet, salaries: write the amount once and reuse it." }}
        action={
          <Can code={PERMISSIONS.recurringExpense.create}>
            <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" /> Add bill
            </Button>
          </Can>
        }
      >
        <ul className="divide-y divide-slate-100">
          {data?.results.map((bill) => (
            <li key={bill.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 text-sm">
              <div className="min-w-44 flex-1">
                <p className="font-medium text-slate-900">{bill.category_name}</p>
                <p className="text-[13px] text-slate-500">
                  {EVERY[bill.frequency] ?? statusLabel(bill.frequency)}
                  {bill.is_active ? `, next on ${formatDate(bill.next_run_date)}` : ", stopped"}
                </p>
              </div>
              <span className="font-medium text-slate-900">{formatMoney(bill.subtotal, bill.currency)}</span>
              <Can code={PERMISSIONS.recurringExpense.generate}>
                <Button size="sm" variant="outline" disabled={!bill.is_active} loading={write.isPending && write.variables === bill.id} onClick={() => write.mutate(bill.id)}>
                  Write it down now
                </Button>
              </Can>
            </li>
          ))}
        </ul>
      </Panel>
      {adding && (
        <BillModal
          onClose={() => setAdding(false)}
          onAdded={() => {
            refresh();
            setAdding(false);
          }}
        />
      )}
    </>
  );
}

function BillModal({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const { data: categories } = useQuery({ queryKey: ["expense-categories", "options"], queryFn: () => expenseCategoriesApi.list(everything) });
  const [form, setForm] = useState({ category_id: "", subtotal: "", frequency: "monthly", start_date: "" });
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));
  const saving = useMutation({
    mutationFn: () => recurringExpensesApi.create({ ...form, currency: "NPR" }),
    onSuccess: () => {
      onAdded();
      push({ variant: "success", title: "Regular bill added" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add the bill", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Add a regular bill"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!form.category_id || !(Number(form.subtotal) > 0) || !form.start_date} loading={saving.isPending} onClick={() => saving.mutate()}>
            Add bill
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select label="Category" required placeholder="Choose a category" options={stillUsed(categories?.results).map((c) => ({ value: c.id, label: c.name }))} value={form.category_id} onChange={(e) => set({ category_id: e.target.value })} />
        <Input label="Amount" type="number" min="0" step="0.01" required value={form.subtotal} onChange={(e) => set({ subtotal: e.target.value })} />
        <Select label="How often" options={Object.entries(EVERY).map(([value, label]) => ({ value, label }))} value={form.frequency} onChange={(e) => set({ frequency: e.target.value })} />
        <Input label="First due on" type="date" required value={form.start_date} onChange={(e) => set({ start_date: e.target.value })} />
      </div>
    </Modal>
  );
}
