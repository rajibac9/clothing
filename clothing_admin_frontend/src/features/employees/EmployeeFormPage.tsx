import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { z } from "zod";

import { departmentsApi, employeesApi, jobPositionsApi } from "@/api/services/employees";
import { branchesApi, warehousesApi } from "@/api/services/org";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useToast } from "@/components/ui/ToastProvider";
import { fieldErrorsFrom, friendlyErrorMessage } from "@/utils/apiError";
import { stillUsed } from "@/utils/stillUsed";

const schema = z.object({
  first_name: z.string().min(1, "First name is required.").max(100),
  last_name: z.string().min(1, "Last name is required.").max(100),
  display_name: z.string().optional(),
  gender: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  mobile_phone: z.string().optional(),
  department_id: z.string().optional(),
  position_id: z.string().optional(),
  branch_id: z.string().optional(),
  warehouse_id: z.string().optional(),
  employment_type: z.string().optional(),
  hire_date: z.string().min(1, "Hire date is required."),
  notes: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const EMPLOYMENT_TYPE_OPTIONS = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "contract", label: "Contract" },
  { value: "intern", label: "Intern" },
];

export function EmployeeFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();

  const { data: employee } = useQuery({ queryKey: ["employees", id], queryFn: () => employeesApi.get(id!), enabled: isEdit });
  const { data: departments } = useQuery({ queryKey: ["departments", "options"], queryFn: () => departmentsApi.list({ page_size: 100 }) });
  const { data: positions } = useQuery({ queryKey: ["job-positions", "options"], queryFn: () => jobPositionsApi.list({ page_size: 100 }) });
  const { data: branches } = useQuery({ queryKey: ["branches", "options"], queryFn: () => branchesApi.list({ page_size: 100 }) });
  const { data: warehouses } = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list({ page_size: 100 }) });

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { employment_type: "full_time", gender: "unspecified" } });

  useEffect(() => {
    if (employee) {
      reset({
        first_name: employee.first_name,
        last_name: employee.last_name,
        display_name: employee.display_name,
        gender: employee.gender,
        email: employee.email,
        phone: employee.phone,
        mobile_phone: employee.mobile_phone,
        department_id: employee.department_id ?? "",
        position_id: employee.position_id ?? "",
        branch_id: employee.branch_id ?? "",
        warehouse_id: employee.warehouse_id ?? "",
        employment_type: employee.employment_type,
        hire_date: employee.hire_date,
        notes: employee.notes ?? "",
      });
    }
  }, [employee, reset]);

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload = {
        ...values,
        department_id: values.department_id || null,
        position_id: values.position_id || null,
        branch_id: values.branch_id || null,
        warehouse_id: values.warehouse_id || null,
      };
      return isEdit ? employeesApi.update(id!, payload) : employeesApi.create(payload);
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      push({ variant: "success", title: isEdit ? "Employee updated" : "Employee added" });
      navigate(`/app/employees/${saved.id}`);
    },
    onError: (err) => {
      const fieldErrors = fieldErrorsFrom(err);
      for (const [field, message] of Object.entries(fieldErrors)) setError(field as keyof FormValues, { message });
      if (Object.keys(fieldErrors).length === 0) push({ variant: "error", title: "Couldn't save employee", description: friendlyErrorMessage(err) });
    },
  });

  // Never an empty form for a record that did not load: saving it would wipe the record.
  if (isEdit && !employee) return <FullPageSpinner />;

  const departmentOptions = stillUsed(departments?.results, employee?.department_id).map((d) => ({ value: d.id, label: d.name }));
  const positionOptions = stillUsed(positions?.results, employee?.position_id).map((p) => ({ value: p.id, label: p.name }));
  const branchOptions = (branches?.results ?? []).map((b) => ({ value: b.id, label: b.name }));
  const warehouseOptions = (warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader title={isEdit ? "Edit Employee" : "Add Employee"} breadcrumbs={[{ label: "Employees", to: "/app/employees" }, { label: isEdit ? "Edit" : "New" }]} />

      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="flex flex-col gap-4">
        <Card>
          <CardHeader title="Basic Information" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="First Name" required error={errors.first_name?.message} {...register("first_name")} />
            <Input label="Last Name" required error={errors.last_name?.message} {...register("last_name")} />
            <Input label="Display Name" hint="Shown throughout the app; defaults to full name" {...register("display_name")} />
            <Select label="Gender" options={[{ value: "unspecified", label: "Unspecified" }, { value: "male", label: "Male" }, { value: "female", label: "Female" }, { value: "other", label: "Other" }]} {...register("gender")} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Contact" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Email" type="email" error={errors.email?.message} {...register("email")} />
            <Input label="Phone" {...register("phone")} />
            <Input label="Mobile Phone" {...register("mobile_phone")} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Employment" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Department" placeholder="No department" options={departmentOptions} {...register("department_id")} />
            <Select label="Position" placeholder="No position" options={positionOptions} {...register("position_id")} />
            <Select label="Branch" placeholder="No branch" options={branchOptions} {...register("branch_id")} />
            <Select label="Warehouse" placeholder="No warehouse" options={warehouseOptions} {...register("warehouse_id")} />
            <Select label="Employment Type" options={EMPLOYMENT_TYPE_OPTIONS} {...register("employment_type")} />
            <Input label="Hire Date" type="date" required error={errors.hire_date?.message} {...register("hire_date")} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Notes" />
          <CardBody>
            <Textarea label="Notes" {...register("notes")} />
          </CardBody>
        </Card>

        {mutation.isError && Object.keys(fieldErrorsFrom(mutation.error)).length === 0 && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>Cancel</Button>
          <Button type="submit" loading={isSubmitting || mutation.isPending}>{isEdit ? "Save Changes" : "Add Employee"}</Button>
        </div>
      </form>
    </div>
  );
}
