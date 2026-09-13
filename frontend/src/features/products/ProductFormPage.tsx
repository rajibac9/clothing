import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { z } from "zod";

import { productsApi } from "@/api/services/products";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { useToast } from "@/components/ui/ToastProvider";
import { fieldErrorsFrom, friendlyErrorMessage } from "@/utils/apiError";
import { useProductReferenceOptions } from "./useProductReferenceOptions";

const schema = z.object({
  name: z.string().min(1, "Product name is required.").max(255),
  sku: z.string().min(1, "SKU is required.").max(64),
  barcode: z.string().max(64).optional(),
  category_id: z.string().optional(),
  brand_id: z.string().optional(),
  unit_id: z.string().optional(),
  short_description: z.string().max(500).optional(),
  description: z.string().optional(),
  cost_price: z.string().optional(),
  selling_price: z.string().min(1, "Selling price is required."),
  compare_at_price: z.string().optional(),
  tax_inclusive: z.boolean().optional(),
  status: z.enum(["draft", "active"]).optional(),
});
type FormValues = z.infer<typeof schema>;

const PRODUCT_TYPE_LABEL = "Physical"; // Phase 26 spec section 16-17: no clothing-specific fields forced on any retailer.

export function ProductFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { categoryOptions, brandOptions, unitOptions } = useProductReferenceOptions();

  const { data: product, isLoading } = useQuery({
    queryKey: ["products", id],
    queryFn: () => productsApi.get(id!),
    enabled: isEdit,
  });

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { status: "draft" } });

  useEffect(() => {
    if (product) {
      reset({
        name: product.name,
        sku: product.sku,
        barcode: product.barcode,
        category_id: product.category_id ?? "",
        brand_id: product.brand_id ?? "",
        unit_id: product.unit_id ?? "",
        short_description: product.short_description,
        description: product.description,
        cost_price: product.cost_price,
        selling_price: product.selling_price,
        compare_at_price: product.compare_at_price ?? "",
        tax_inclusive: product.tax_inclusive,
      });
    }
  }, [product, reset]);

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload = {
        ...values,
        category_id: values.category_id || null,
        brand_id: values.brand_id || null,
        unit_id: values.unit_id || null,
        compare_at_price: values.compare_at_price || null,
      };
      return isEdit ? productsApi.update(id!, payload) : productsApi.create(payload);
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      push({ variant: "success", title: isEdit ? "Product updated" : "Product created" });
      navigate(`/app/products/${saved.id}`);
    },
    onError: (err) => {
      const fieldErrors = fieldErrorsFrom(err);
      for (const [field, message] of Object.entries(fieldErrors)) {
        setError(field as keyof FormValues, { message });
      }
      if (Object.keys(fieldErrors).length === 0) {
        push({ variant: "error", title: "Couldn't save product", description: friendlyErrorMessage(err) });
      }
    },
  });

  if (isEdit && isLoading) return <FullPageSpinner />;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader
        title={isEdit ? "Edit Product" : "Add Product"}
        breadcrumbs={[{ label: "Products", to: "/app/products" }, { label: isEdit ? "Edit" : "New" }]}
      />

      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="flex flex-col gap-4">
        <Card>
          <CardHeader title="Basic Information" />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input label="Product Name" required error={errors.name?.message} {...register("name")} />
            <Input label="SKU" required error={errors.sku?.message} {...register("sku")} />
            <Input label="Barcode" error={errors.barcode?.message} {...register("barcode")} />
            <Select
              label="Category"
              placeholder="Uncategorized"
              options={categoryOptions}
              {...register("category_id")}
            />
            <Select label="Brand" placeholder="No brand" options={brandOptions} {...register("brand_id")} />
            <Select label="Unit" placeholder="No unit" options={unitOptions} {...register("unit_id")} />
            <div className="sm:col-span-2">
              <Textarea label="Short Description" hint="Shown in listings" {...register("short_description")} />
            </div>
            <div className="sm:col-span-2">
              <Textarea label="Description" {...register("description")} />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Pricing" description="All amounts are in your business's base currency." />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Cost Price"
              type="number"
              step="0.01"
              hint="Visible only to users with cost-view permission"
              error={errors.cost_price?.message}
              {...register("cost_price")}
            />
            <Input
              label="Selling Price"
              type="number"
              step="0.01"
              required
              error={errors.selling_price?.message}
              {...register("selling_price")}
            />
            <Input
              label="Compare-at Price"
              type="number"
              step="0.01"
              hint="Shown crossed out, optional"
              error={errors.compare_at_price?.message}
              {...register("compare_at_price")}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Inventory" description={`Type: ${PRODUCT_TYPE_LABEL} -- stock is tracked automatically once this product receives stock.`} />
          <CardBody>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" {...register("tax_inclusive")} />
              Selling price includes tax
            </label>
          </CardBody>
        </Card>

        {!isEdit && (
          <Card>
            <CardHeader title="Publish" />
            <CardBody>
              <Select
                label="Status"
                options={[
                  { value: "draft", label: "Draft (not visible for sale)" },
                  { value: "active", label: "Active" },
                ]}
                {...register("status")}
              />
            </CardBody>
          </Card>
        )}

        {mutation.isError && Object.keys(fieldErrorsFrom(mutation.error)).length === 0 && (
          <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting || mutation.isPending}>
            {isEdit ? "Save Changes" : "Create Product"}
          </Button>
        </div>
      </form>
    </div>
  );
}
