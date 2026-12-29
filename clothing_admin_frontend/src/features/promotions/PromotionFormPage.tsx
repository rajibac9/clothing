import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import { promotionsApi } from "@/api/services/promotions";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { useTenant } from "@/app/providers/TenantProvider";
import { fieldErrorsFrom, friendlyErrorMessage } from "@/utils/apiError";

/**
 * Only PERCENTAGE_DISCOUNT/FIXED_AMOUNT_DISCOUNT are offered (the only
 * two types apps.promotions.services.promotions.create_promotion
 * reliably supports today -- see PromotionCreateInput's own docstring).
 * Every promotion created here uses the ALL_PRODUCTS/ALL_CUSTOMERS/
 * ALL_BRANCHES/ALL channel scope defaults; targeting specific products,
 * customers, or branches is a deliberately deferred increment (those
 * scopes' own nested endpoints exist on the API but have no UI yet).
 */
const schema = z
  .object({
    name: z.string().min(1, "Name is required.").max(200),
    code: z.string().optional(),
    description: z.string().optional(),
    promotion_type: z.enum(["percentage_discount", "fixed_amount_discount"]),
    percentage: z.string().optional(),
    fixed_amount: z.string().optional(),
    minimum_order_amount: z.string().optional(),
    usage_limit: z.string().optional(),
    usage_limit_per_customer: z.string().optional(),
    start_at: z.string().min(1, "Start date is required."),
    end_at: z.string().optional(),
  })
  .refine((v) => (v.promotion_type === "percentage_discount" ? !!v.percentage : !!v.fixed_amount), {
    message: "Enter a value for the selected discount type.",
    path: ["percentage"],
  });
type FormValues = z.infer<typeof schema>;

export function PromotionFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { tenant } = useTenant();

  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { promotion_type: "percentage_discount" } });

  const promotionType = useWatch({ control, name: "promotion_type" });

  const mutation = useMutation({
    mutationFn: (v: FormValues) =>
      promotionsApi.create({
        name: v.name,
        code: v.code,
        description: v.description,
        promotion_type: v.promotion_type,
        percentage: v.promotion_type === "percentage_discount" ? v.percentage : null,
        fixed_amount: v.promotion_type === "fixed_amount_discount" ? v.fixed_amount : null,
        minimum_order_amount: v.minimum_order_amount,
        currency: tenant?.currency ?? "NPR",
        usage_limit: v.usage_limit ? Number(v.usage_limit) : null,
        usage_limit_per_customer: v.usage_limit_per_customer ? Number(v.usage_limit_per_customer) : null,
        start_at: new Date(v.start_at).toISOString(),
        end_at: v.end_at ? new Date(v.end_at).toISOString() : null,
      }),
    onSuccess: (promo) => {
      void queryClient.invalidateQueries({ queryKey: ["promotions"] });
      push({ variant: "success", title: "Promotion created" });
      navigate(`/app/promotions/${promo.id}`);
    },
    onError: (err) => {
      const fieldErrors = fieldErrorsFrom(err);
      for (const [field, message] of Object.entries(fieldErrors)) setError(field as keyof FormValues, { message });
      if (Object.keys(fieldErrors).length === 0) push({ variant: "error", title: "Couldn't create promotion", description: friendlyErrorMessage(err) });
    },
  });

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <PageHeader title="New promotion" description="Money off every order that fits. For a code shoppers type, add a coupon to it afterwards." breadcrumbs={[{ label: "Promotions", to: "/app/promotions" }, { label: "New" }]} />

      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="flex flex-col gap-4">
        <Card>
          <CardHeader title="Name" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Name" placeholder="Tihar 10%" required error={errors.name?.message} {...register("name")} />
            <Input label="Code" hint="You can leave this empty" {...register("code")} />
            <div className="sm:col-span-2">
              <Textarea label="Description" {...register("description")} />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Discount" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="How"
              options={[
                { value: "percentage_discount", label: "A part of the price (%)" },
                { value: "fixed_amount_discount", label: "An amount in rupees" },
              ]}
              {...register("promotion_type")}
            />
            {promotionType === "percentage_discount" ? (
              <Input label="Percent off" type="number" step="0.01" required error={errors.percentage?.message} {...register("percentage")} />
            ) : (
              <Input label="Rupees off" type="number" step="0.01" required error={errors.percentage?.message} {...register("fixed_amount")} />
            )}
            <Input label="Only for orders from" type="number" step="0.01" {...register("minimum_order_amount")} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="When, and how often" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Times it can be used" type="number" hint="Empty: as often as you like" {...register("usage_limit")} />
            <Input label="Times for one customer" type="number" hint="Empty: as often as they like" {...register("usage_limit_per_customer")} />
            <Input label="Starts" type="datetime-local" required error={errors.start_at?.message} {...register("start_at")} />
            <Input label="Ends" type="datetime-local" hint="Empty: until you stop it" {...register("end_at")} />
          </CardBody>
        </Card>

        {mutation.isError && Object.keys(fieldErrorsFrom(mutation.error)).length === 0 && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>Cancel</Button>
          <Button type="submit" loading={isSubmitting || mutation.isPending}>Create promotion</Button>
        </div>
      </form>
    </div>
  );
}
