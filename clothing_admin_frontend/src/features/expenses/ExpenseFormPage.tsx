import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { z } from "zod";

import { expenseCategoriesApi, expensePayeesApi, expensesApi } from "@/api/services/expenses";
import { branchesApi, warehousesApi } from "@/api/services/org";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useToast } from "@/components/ui/ToastProvider";
import { useTenant } from "@/app/providers/TenantProvider";
import { fieldErrorsFrom, friendlyErrorMessage } from "@/utils/apiError";
import { stillUsed } from "@/utils/stillUsed";

const schema = z.object({
  category_id: z.string().min(1, "Category is required."),
  payee_id: z.string().optional(),
  branch_id: z.string().optional(),
  warehouse_id: z.string().optional(),
  expense_date: z.string().min(1, "Date is required."),
  description: z.string().optional(),
  reference_number: z.string().optional(),
  subtotal: z.string().min(1, "Amount is required."),
  tax_amount: z.string().optional(),
  notes: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

export function ExpenseFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { tenant } = useTenant();

  const { data: expense } = useQuery({ queryKey: ["expenses", id], queryFn: () => expensesApi.get(id!), enabled: isEdit });
  const { data: categories } = useQuery({ queryKey: ["expense-categories", "options"], queryFn: () => expenseCategoriesApi.list({ page_size: 100 }) });
  const { data: payees } = useQuery({ queryKey: ["expense-payees", "options"], queryFn: () => expensePayeesApi.list({ page_size: 100 }) });
  const { data: branches } = useQuery({ queryKey: ["branches", "options"], queryFn: () => branchesApi.list({ page_size: 100 }) });
  const { data: warehouses } = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list({ page_size: 100 }) });

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (expense) {
      reset({
        category_id: expense.category_id,
        payee_id: expense.payee_id ?? "",
        branch_id: expense.branch_id ?? "",
        warehouse_id: expense.warehouse_id ?? "",
        expense_date: expense.expense_date,
        description: expense.description,
        reference_number: expense.reference_number,
        subtotal: expense.subtotal,
        tax_amount: expense.tax_amount,
        notes: expense.notes,
      });
    }
  }, [expense, reset]);

  const mutation = useMutation({
    mutationFn: (v: FormValues) => {
      const payload = { ...v, payee_id: v.payee_id || null, branch_id: v.branch_id || null, warehouse_id: v.warehouse_id || null, currency: tenant?.currency ?? "NPR" };
      return isEdit ? expensesApi.update(id!, payload) : expensesApi.create(payload);
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["expenses"] });
      push({ variant: "success", title: isEdit ? "Expense updated" : "Expense created" });
      navigate(`/app/expenses/${saved.id}`);
    },
    onError: (err) => {
      const fieldErrors = fieldErrorsFrom(err);
      for (const [field, message] of Object.entries(fieldErrors)) setError(field as keyof FormValues, { message });
      if (Object.keys(fieldErrors).length === 0) push({ variant: "error", title: "Couldn't save expense", description: friendlyErrorMessage(err) });
    },
  });

  // Never an empty form for a record that did not load: saving it would wipe the record.
  if (isEdit && !expense) return <FullPageSpinner />;
  const categoryOptions = stillUsed(categories?.results, expense?.category_id).map((c) => ({ value: c.id, label: c.name }));
  const payeeOptions = stillUsed(payees?.results, expense?.payee_id).map((p) => ({ value: p.id, label: p.name }));
  const branchOptions = (branches?.results ?? []).map((b) => ({ value: b.id, label: b.name }));
  const warehouseOptions = (warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }));

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <PageHeader title={isEdit ? "Edit expense" : "New expense"} breadcrumbs={[{ label: "Expenses", to: "/app/expenses" }, { label: isEdit ? "Edit" : "New" }]} />

      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="flex flex-col gap-4">
        <Card>
          <CardHeader title="How much" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Amount without VAT" type="number" step="0.01" required error={errors.subtotal?.message} {...register("subtotal")} />
            <Input label="VAT on it" type="number" step="0.01" {...register("tax_amount")} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="What for" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Category" required placeholder="Rent, wages, packing" options={categoryOptions} error={errors.category_id?.message} {...register("category_id")} />
            <Select label="Paid to" placeholder="Not said" options={payeeOptions} {...register("payee_id")} />
            <Select label="Branch" placeholder="No branch" options={branchOptions} {...register("branch_id")} />
            <Select label="Warehouse" placeholder="No warehouse" options={warehouseOptions} {...register("warehouse_id")} />
            <Input label="Date" type="date" required error={errors.expense_date?.message} {...register("expense_date")} />
            <Input label="Bill number" {...register("reference_number")} />
            <div className="sm:col-span-2">
              <Input label="Description" {...register("description")} />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Note" />
          <CardBody>
            <Textarea aria-label="Note" {...register("notes")} />
          </CardBody>
        </Card>

        {mutation.isError && Object.keys(fieldErrorsFrom(mutation.error)).length === 0 && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>Cancel</Button>
          <Button type="submit" loading={isSubmitting || mutation.isPending}>{isEdit ? "Save" : "Create expense"}</Button>
        </div>
      </form>
    </div>
  );
}
