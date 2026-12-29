import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { z } from "zod";

import { suppliersApi } from "@/api/services/customers";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useToast } from "@/components/ui/ToastProvider";
import { fieldErrorsFrom, friendlyErrorMessage } from "@/utils/apiError";

const SUPPLIER_TYPE_OPTIONS = [
  { value: "manufacturer", label: "Manufacturer" },
  { value: "wholesaler", label: "Wholesaler" },
  { value: "distributor", label: "Distributor" },
  { value: "importer", label: "Importer" },
  { value: "local_vendor", label: "Local seller" },
  { value: "other", label: "Other" },
];

const schema = z.object({
  name: z.string().min(1, "Supplier name is required.").max(255),
  code: z.string().max(32).optional(),
  supplier_type: z.string().optional(),
  legal_name: z.string().max(255).optional(),
  tax_number: z.string().max(100).optional(),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().max(30).optional(),
  website: z.string().optional(),
  payment_terms: z.string().max(100).optional(),
  currency: z.string().max(3).optional(),
  is_preferred: z.boolean().optional(),
  notes: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

export function SupplierFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();

  const { data: supplier } = useQuery({ queryKey: ["suppliers", id], queryFn: () => suppliersApi.get(id!), enabled: isEdit });

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (supplier) {
      reset({
        name: supplier.name,
        code: supplier.code,
        supplier_type: supplier.supplier_type,
        legal_name: supplier.legal_name,
        tax_number: supplier.tax_number,
        email: supplier.email,
        phone: supplier.phone,
        website: supplier.website,
        payment_terms: supplier.payment_terms,
        currency: supplier.currency,
        is_preferred: supplier.is_preferred,
        notes: supplier.notes,
      });
    }
  }, [supplier, reset]);

  const mutation = useMutation({
    mutationFn: (values: FormValues) => (isEdit ? suppliersApi.update(id!, values) : suppliersApi.create(values as FormValues & { name: string })),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      push({ variant: "success", title: isEdit ? "Supplier updated" : "Supplier created" });
      navigate(`/app/suppliers/${saved.id}`);
    },
    onError: (err) => {
      const fieldErrors = fieldErrorsFrom(err);
      for (const [field, message] of Object.entries(fieldErrors)) setError(field as keyof FormValues, { message });
      if (Object.keys(fieldErrors).length === 0) push({ variant: "error", title: "Couldn't save supplier", description: friendlyErrorMessage(err) });
    },
  });

  // Never an empty form for a record that did not load: saving it would wipe the record.
  if (isEdit && !supplier) return <FullPageSpinner />;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader title={isEdit ? supplier!.name : "New supplier"} breadcrumbs={[{ label: "Suppliers", to: "/app/suppliers" }, { label: isEdit ? "Edit" : "New" }]} />

      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="flex flex-col gap-4">
        <Card>
          <CardHeader title="Who" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Name" required error={errors.name?.message} {...register("name")} />
            <Input label="Code" hint="Empty: made for you" error={errors.code?.message} {...register("code")} />
            <Select label="Kind" placeholder="Not said" options={SUPPLIER_TYPE_OPTIONS} {...register("supplier_type")} />
            <Input label="Registered name" {...register("legal_name")} />
            <Input label="PAN or VAT number" {...register("tax_number")} />
            <Input label="Currency" placeholder="NPR" maxLength={3} {...register("currency")} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="How to reach and pay them" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Email" type="email" error={errors.email?.message} {...register("email")} />
            <Input label="Phone" {...register("phone")} />
            <Input label="Website" {...register("website")} />
            <Input label="When you pay" placeholder="30 days after delivery" {...register("payment_terms")} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Worth remembering" />
          <CardBody className="flex flex-col gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" {...register("is_preferred")} />
              Ask this one first
            </label>
            <Textarea aria-label="Worth remembering" {...register("notes")} />
          </CardBody>
        </Card>

        {mutation.isError && Object.keys(fieldErrorsFrom(mutation.error)).length === 0 && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>Cancel</Button>
          <Button type="submit" loading={isSubmitting || mutation.isPending}>{isEdit ? "Save" : "Create supplier"}</Button>
        </div>
      </form>
    </div>
  );
}
