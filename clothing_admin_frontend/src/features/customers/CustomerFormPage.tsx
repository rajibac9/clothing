import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { z } from "zod";

import { customerGroupsApi, customersApi } from "@/api/services/customers";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useToast } from "@/components/ui/ToastProvider";
import { fieldErrorsFrom, friendlyErrorMessage } from "@/utils/apiError";
import type { DuplicateCandidate } from "@/types/customers";

const CUSTOMER_TYPE_OPTIONS = [
  { value: "individual", label: "Person" },
  { value: "business", label: "Business" },
];

const schema = z.object({
  customer_type: z.string().optional(),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  company_name: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional(),
  mobile_phone: z.string().optional(),
  customer_group_id: z.string().optional(),
  notes: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

export function CustomerFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[] | null>(null);

  const { data: customer } = useQuery({ queryKey: ["customers", id], queryFn: () => customersApi.get(id!), enabled: isEdit });
  const { data: groups } = useQuery({ queryKey: ["customer-groups", "options"], queryFn: () => customerGroupsApi.list({ page_size: 100 }) });

  const {
    register,
    handleSubmit,
    getValues,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (customer) {
      reset({
        customer_type: customer.customer_type,
        first_name: customer.first_name,
        last_name: customer.last_name,
        company_name: customer.company_name,
        email: customer.email,
        phone: customer.phone,
        mobile_phone: customer.mobile_phone,
        customer_group_id: customer.customer_group_id ?? "",
        notes: customer.notes,
      });
    }
  }, [customer, reset]);

  const checkDuplicates = useMutation({
    mutationFn: () => {
      const v = getValues();
      return customersApi.duplicateCheck({ email: v.email, phone: v.phone, mobile_phone: v.mobile_phone, first_name: v.first_name, last_name: v.last_name, exclude_customer_id: id });
    },
    onSuccess: (matches) => setDuplicates(matches),
    onError: (err) => push({ variant: "error", title: "Couldn't check duplicates", description: friendlyErrorMessage(err) }),
  });

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload = { ...values, customer_group_id: values.customer_group_id || null };
      return isEdit ? customersApi.update(id!, payload) : customersApi.create(payload);
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      push({ variant: "success", title: isEdit ? "Customer updated" : "Customer created" });
      navigate(`/app/customers/${saved.id}`);
    },
    onError: (err) => {
      const fieldErrors = fieldErrorsFrom(err);
      for (const [field, message] of Object.entries(fieldErrors)) setError(field as keyof FormValues, { message });
      if (Object.keys(fieldErrors).length === 0) push({ variant: "error", title: "Couldn't save customer", description: friendlyErrorMessage(err) });
    },
  });

  // Never an empty form for a record that did not load: saving it would wipe the record.
  if (isEdit && !customer) return <FullPageSpinner />;
  const groupOptions = (groups?.results ?? []).map((g) => ({ value: g.id, label: g.name }));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader title={isEdit ? customer!.display_name : "New customer"} breadcrumbs={[{ label: "Customers", to: "/app/customers" }, { label: isEdit ? "Edit" : "New" }]} />

      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="flex flex-col gap-4">
        <Card>
          <CardHeader title="Who" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label="Kind" options={CUSTOMER_TYPE_OPTIONS} {...register("customer_type")} />
            <Select label="Group" placeholder="No group" options={groupOptions} {...register("customer_group_id")} />
            <Input label="First name" {...register("first_name")} />
            <Input label="Last name" {...register("last_name")} />
            <Input label="Company name" hint="Only for a business" {...register("company_name")} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="How to reach them"
            action={
              <Button type="button" size="sm" variant="outline" loading={checkDuplicates.isPending} onClick={() => checkDuplicates.mutate()}>
                Already a customer?
              </Button>
            }
          />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Email" type="email" error={errors.email?.message} {...register("email")} />
            <Input label="Phone" {...register("phone")} />
            <Input label="Mobile" {...register("mobile_phone")} />
          </CardBody>
          {duplicates && (
            <CardBody className="border-t border-slate-100 pt-3">
              {duplicates.length === 0 ? (
                <Alert variant="success">Nobody else has this name, phone or email.</Alert>
              ) : (
                <Alert variant="warning" title={duplicates.length === 1 ? "One customer looks the same" : `${duplicates.length} customers look the same`}>
                  <ul className="mt-1 flex flex-col gap-1">
                    {duplicates.map((d) => (
                      <li key={d.id}>{d.display_name}, {d.email || d.phone || d.customer_number}</li>
                    ))}
                  </ul>
                </Alert>
              )}
            </CardBody>
          )}
        </Card>

        <Card>
          <CardHeader title="Worth remembering" />
          <CardBody>
            <Textarea label="Notes" placeholder="Their size, what they like, how they want it delivered" {...register("notes")} />
          </CardBody>
        </Card>

        {mutation.isError && Object.keys(fieldErrorsFrom(mutation.error)).length === 0 && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>Cancel</Button>
          <Button type="submit" loading={isSubmitting || mutation.isPending}>{isEdit ? "Save" : "Create customer"}</Button>
        </div>
      </form>
    </div>
  );
}
