import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { z } from "zod";

import { attributesApi, productsApi } from "@/api/services/products";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";
import { fieldErrorsFrom, friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { ProductImagesManager } from "./ProductImagesManager";
import { ProductPreview } from "./ProductPreview";
import { useProductReferenceOptions } from "./useProductReferenceOptions";

const schema = z.object({
  name: z.string().min(1, "It needs a name.").max(255),
  sku: z.string().min(1, "It needs a SKU.").max(64),
  barcode: z.string().max(64).optional(),
  category_id: z.string().optional(),
  brand_id: z.string().optional(),
  unit_id: z.string().optional(),
  short_description: z.string().max(500).optional(),
  description: z.string().optional(),
  cost_price: z.string().optional(),
  selling_price: z.string().min(1, "What does it cost?"),
  compare_at_price: z.string().optional(),
  tax_inclusive: z.boolean().optional(),
  status: z.enum(["draft", "active"]).optional(),
});
type FormValues = z.infer<typeof schema>;

const ACCEPTED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

interface PendingImage {
  key: string;
  type: "file" | "url";
  file?: File;
  previewUrl: string;
  altText: string;
  isPrimary: boolean;
}

/** "Slim linen shirt" is SLIM-LINE-SHIR-417: readable, and two shirts differ by the tail. */
function skuFromName(name: string, tail: number): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9\s]/g, "").split(/\s+/).filter(Boolean);
  return [...(words.length ? words.slice(0, 3).map((w) => w.slice(0, 4)) : ["ITEM"]), tail].join("-");
}

function generateEan13Barcode(): string {
  // Standard internal retail prefix "20" + 10 random digits + EAN-13 check digit
  const digits = [2, 0];
  for (let i = 0; i < 10; i++) {
    digits.push(Math.floor(Math.random() * 10));
  }
  const sum = digits.reduce((acc, d, idx) => acc + d * (idx % 2 === 0 ? 1 : 3), 0);
  const check = (10 - (sum % 10)) % 10;
  return [...digits, check].join("");
}

export function ProductFormPage() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const canManageMedia = can(PERMISSIONS.productMedia.manage);
  const { categoryOptions, brandOptions, unitOptions } = useProductReferenceOptions();

  const skuTail = useRef(Math.floor(100 + Math.random() * 900));
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [uploadMode, setUploadMode] = useState<"file" | "url">("file");
  const [isDragging, setIsDragging] = useState(false);
  const [pendingUrl, setPendingUrl] = useState("");
  const [specValues, setSpecValues] = useState<Record<string, string>>({});

  const { data: product } = useQuery({
    queryKey: ["products", id],
    queryFn: () => productsApi.get(id!),
    enabled: isEdit,
  });

  const { data: specAttrsData } = useQuery({
    queryKey: ["product-attributes", "specs"],
    queryFn: () => attributesApi.list({ is_variant_attribute: "false", is_active: "true", page_size: 100 }),
  });

  const specAttributes = specAttrsData?.results ?? [];

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { status: "active", tax_inclusive: true } });

  const watchedName = watch("name") ?? "";
  const watchedCost = watch("cost_price") ?? "";
  const watchedSelling = watch("selling_price") ?? "";
  const watchedCompareAt = watch("compare_at_price") ?? "";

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
      const initialSpecs: Record<string, string> = {};
      for (const attr of product.attributes ?? []) {
        initialSpecs[attr.attribute_code] = String(attr.value ?? "");
      }
      setSpecValues(initialSpecs);
    }
  }, [product, reset]);

  // The SKU follows the name until somebody writes their own.
  const [ownSku, setOwnSku] = useState(false);
  useEffect(() => {
    if (!isEdit && !ownSku) setValue("sku", watchedName.trim() ? skuFromName(watchedName, skuTail.current) : "");
  }, [isEdit, ownSku, watchedName, setValue]);

  const addPendingFiles = (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const added: PendingImage[] = [];
    for (const file of files) {
      if (!ACCEPTED_MIME_TYPES.includes(file.type)) {
        push({
          variant: "error",
          title: `Unsupported file: ${file.name}`,
          description: "Please select JPEG, PNG, WEBP, or GIF images.",
        });
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        push({
          variant: "error",
          title: `File too large: ${file.name}`,
          description: "Maximum allowed image size is 5 MB.",
        });
        continue;
      }
      added.push({
        key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        type: "file",
        file,
        previewUrl: URL.createObjectURL(file),
        altText: "",
        isPrimary: false,
      });
    }

    if (added.length === 0) return;

    setPendingImages((prev) => {
      const next = [...prev, ...added];
      if (!next.some((item) => item.isPrimary) && next[0]) {
        next[0] = { ...next[0], isPrimary: true };
      }
      return next;
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const addPendingImageUrl = () => {
    const url = pendingUrl.trim();
    if (!url) return;
    try {
      new URL(url);
    } catch {
      push({ variant: "error", title: "Invalid URL", description: "Please enter a valid http:// or https:// image URL." });
      return;
    }

    setPendingImages((prev) => {
      const hasPrimary = prev.some((item) => item.isPrimary);
      return [
        ...prev,
        {
          key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          type: "url",
          previewUrl: url,
          altText: "",
          isPrimary: !hasPrimary,
        },
      ];
    });
    setPendingUrl("");
  };

  const setPendingPrimary = (key: string) => {
    setPendingImages((prev) => prev.map((item) => ({ ...item, isPrimary: item.key === key })));
  };

  const removePendingImage = (key: string) => {
    setPendingImages((prev) => {
      const target = prev.find((item) => item.key === key);
      if (target?.type === "file") URL.revokeObjectURL(target.previewUrl);
      const remaining = prev.filter((item) => item.key !== key);
      if (remaining.length > 0 && !remaining.some((item) => item.isPrimary)) {
        remaining[0] = { ...remaining[0]!, isPrimary: true };
      }
      return remaining;
    });
  };

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      addPendingFiles(e.dataTransfer.files);
    }
  };

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const attributesPayload = Object.entries(specValues)
        .filter(([, val]) => val !== "" && val !== undefined)
        .map(([attribute_code, value]) => ({ attribute_code, value }));

      const payload = {
        ...values,
        category_id: values.category_id || null,
        brand_id: values.brand_id || null,
        unit_id: values.unit_id || null,
        cost_price: values.cost_price || undefined,
        compare_at_price: values.compare_at_price || null,
        ...(specAttributes.length > 0 ? { attributes: attributesPayload } : {}),
      };
      const saved = isEdit ? await productsApi.update(id!, payload) : await productsApi.create(payload);

      if (!isEdit && pendingImages.length > 0 && canManageMedia) {
        const ordered = [
          ...pendingImages.filter((img) => img.isPrimary),
          ...pendingImages.filter((img) => !img.isPrimary),
        ];
        for (let i = 0; i < ordered.length; i++) {
          const item = ordered[i]!;
          try {
            if (item.type === "file" && item.file) {
              await productsApi.uploadImage(saved.id, item.file, {
                alt_text: item.altText || saved.name,
                sort_order: i,
              });
            } else {
              await productsApi.addImageUrl(saved.id, {
                image_url: item.previewUrl,
                alt_text: item.altText || saved.name,
                sort_order: i,
              });
            }
          } catch (imgErr) {
            push({
              variant: "error",
              title: "One or more images couldn't be uploaded",
              description: friendlyErrorMessage(imgErr),
            });
          }
        }
      }

      return saved;
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      void queryClient.invalidateQueries({ queryKey: ["products", saved.id] });
      push({
        variant: "success",
        title: isEdit ? "Saved" : `${saved.name} is in your shop`,
        description: isEdit ? undefined : "Now pick its sizes and colors.",
      });
      navigate(`/app/products/${saved.id}`);
    },
    onError: (err) => {
      const fieldErrors = fieldErrorsFrom(err);
      for (const [field, message] of Object.entries(fieldErrors)) {
        setError(field as keyof FormValues, { message });
      }
      if (Object.keys(fieldErrors).length === 0) {
        push({ variant: "error", title: "The product was not saved", description: friendlyErrorMessage(err) });
      }
    },
  });

  // Never an empty form for a record that did not load: saving it would wipe the record.
  if (isEdit && !product) return <FullPageSpinner />;

  const errorsOnForm = mutation.isError && Object.keys(fieldErrorsFrom(mutation.error)).length === 0;
  const firstPhoto = isEdit
    ? (product?.primary_image?.image_url ?? null)
    : ((pendingImages.find((p) => p.isPrimary) ?? pendingImages[0])?.previewUrl ?? null);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <PageHeader
        title={isEdit ? product!.name : "New product"}
        description={isEdit ? undefined : "Say what it is and what it costs. You pick its sizes and colors on the next page."}
        breadcrumbs={[{ label: "Products", to: "/app/products" }, ...(isEdit ? [{ label: product!.name, to: `/app/products/${id}` }, { label: "Edit" }] : [{ label: "New" }])]}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <form onSubmit={handleSubmit((v) => mutation.mutate(v))} noValidate className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader title="What it is" />
            <CardBody className="flex flex-col gap-4">
              <Input label="Product name" required autoFocus={!isEdit} placeholder="Slim linen shirt" error={errors.name?.message} {...register("name")} />
              <Input label="In one line" placeholder="Light, breathes well, softer after every wash" {...register("short_description")} />
              <Textarea label="Description" placeholder="What is it made of? How does it fit? How do you wash it?" {...register("description")} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select label="Category" placeholder="Choose one" options={categoryOptions} {...register("category_id")} />
                <Select label="Brand" placeholder="No brand" options={brandOptions} {...register("brand_id")} />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Price" description="A size or a color can have its own price later." />
            <CardBody className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input label="Selling price" type="number" inputMode="decimal" step="0.01" min="0" placeholder="0" required error={errors.selling_price?.message} {...register("selling_price")} />
                <Input label="Price before a sale" type="number" inputMode="decimal" step="0.01" min="0" placeholder="0" hint="Shown crossed out" error={errors.compare_at_price?.message} {...register("compare_at_price")} />
                <Input label="What you paid" type="number" inputMode="decimal" step="0.01" min="0" placeholder="0" hint="Shoppers never see it" error={errors.cost_price?.message} {...register("cost_price")} />
              </div>
              <label className="flex w-fit items-center gap-2.5 text-sm text-slate-700">
                <input type="checkbox" {...register("tax_inclusive")} className="h-4 w-4" />
                VAT is already in the selling price
              </label>
            </CardBody>
          </Card>

          {isEdit && product ? (
            <ProductImagesManager productId={product.id} productName={product.name} images={product.images} />
          ) : (
            canManageMedia && (
              <Card>
                <CardHeader
                  title="Photos"
                  description="Front first, then the back, then the cloth up close."
                  action={
                    <Button type="button" size="sm" variant="ghost" onClick={() => setUploadMode(uploadMode === "file" ? "url" : "file")}>
                      {uploadMode === "file" ? "Use a link instead" : "Upload instead"}
                    </Button>
                  }
                />
                <CardBody className="flex flex-col gap-4">
                  {uploadMode === "file" ? (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        aria-label="Photos"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        multiple
                        className="hidden"
                        onChange={(e) => e.target.files && addPendingFiles(e.target.files)}
                      />
                      <button
                        type="button"
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDragging(true);
                        }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                        className={cn(
                          "flex flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors",
                          isDragging ? "border-brand-500 bg-brand-50" : "border-slate-300 hover:border-slate-500",
                        )}
                      >
                        <ImagePlus aria-hidden className="h-6 w-6 text-slate-400" strokeWidth={1.5} />
                        <span className="text-sm font-medium text-slate-900">Choose photos, or drop them here</span>
                        <span className="text-[13px] text-slate-500">JPG, PNG or WebP, up to 5 MB each</span>
                      </button>
                    </>
                  ) : (
                    <div className="flex items-end gap-2">
                      <div className="flex-1">
                        <Input
                          label="Link to a photo"
                          type="url"
                          placeholder="https://"
                          value={pendingUrl}
                          onChange={(e) => setPendingUrl(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addPendingImageUrl();
                            }
                          }}
                        />
                      </div>
                      <Button type="button" variant="outline" disabled={!pendingUrl.trim()} onClick={addPendingImageUrl}>
                        Add
                      </Button>
                    </div>
                  )}

                  {pendingImages.length > 0 && (
                    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                      {pendingImages.map((img) => (
                        <li key={img.key} className="relative">
                          <button
                            type="button"
                            aria-pressed={img.isPrimary}
                            aria-label={img.isPrimary ? "The first photo" : "Make this the first photo"}
                            onClick={() => setPendingPrimary(img.key)}
                            className={cn("block aspect-[4/5] w-full overflow-hidden rounded-lg border bg-slate-100", img.isPrimary ? "border-brand-500 ring-2 ring-brand-500" : "border-slate-200 hover:border-slate-500")}
                          >
                            <img src={img.previewUrl} alt="" className="h-full w-full object-cover" />
                          </button>
                          {img.isPrimary && <span className="absolute bottom-2 left-2 rounded-md bg-primary px-1.5 py-0.5 text-xs font-medium text-on-primary">First</span>}
                          <button
                            type="button"
                            aria-label="Remove this photo"
                            title="Remove"
                            onClick={() => removePendingImage(img.key)}
                            className="absolute top-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-lg bg-surface text-slate-600 shadow-card hover:text-danger-600"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardBody>
              </Card>
            )
          )}

          {specAttributes.length > 0 && (
            <Card>
              <CardHeader title="More about it" description="Leave empty what does not matter." />
              <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {specAttributes.map((attr) => {
                  const val = specValues[attr.code] ?? "";
                  if (attr.data_type === "choice") {
                    const choices =
                      attr.options && attr.options.length > 0
                        ? attr.options.filter((o) => o.is_active !== false).map((o) => o.value)
                        : attr.choices ?? [];
                    return (
                      <Select
                        key={attr.id}
                        label={attr.name}
                        placeholder={"Not set"}
                        value={val}
                        onChange={(e) => setSpecValues((prev) => ({ ...prev, [attr.code]: e.target.value }))}
                        options={choices.map((c) => ({ value: c, label: c }))}
                      />
                    );
                  }
                  if (attr.data_type === "boolean") {
                    return (
                      <Select
                        key={attr.id}
                        label={attr.name}
                        placeholder="Not set"
                        value={val}
                        onChange={(e) => setSpecValues((prev) => ({ ...prev, [attr.code]: e.target.value }))}
                        options={[
                          { value: "true", label: "Yes" },
                          { value: "false", label: "No" },
                        ]}
                      />
                    );
                  }
                  return (
                    <Input
                      key={attr.id}
                      label={attr.name}
                      type={attr.data_type === "number" ? "number" : "text"}
                      value={val}
                      onChange={(e) => setSpecValues((prev) => ({ ...prev, [attr.code]: e.target.value }))}
                    />
                  );
                })}
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="For your own shelves" description="Shoppers never see these." />
            <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="SKU" required hint={isEdit ? undefined : "Made from the name. Change it if you have your own."} error={errors.sku?.message} {...register("sku", { onChange: () => setOwnSku(true) })} />
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <Input label="Barcode" placeholder="Scan it, or make one" error={errors.barcode?.message} {...register("barcode")} />
                </div>
                <Button type="button" variant="outline" className="mt-[1.625rem]" onClick={() => setValue("barcode", generateEan13Barcode(), { shouldValidate: true, shouldDirty: true })}>
                  Make one
                </Button>
              </div>
              <Select label="Counted in" placeholder="Pieces" options={unitOptions} {...register("unit_id")} />
              {!isEdit && (
                <Select
                  label="Status"
                  options={[
                    { value: "active", label: "Active" },
                    { value: "draft", label: "Draft, not on sale yet" },
                  ]}
                  {...register("status")}
                />
              )}
            </CardBody>
          </Card>

          {errorsOnForm && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

          <div className="flex items-center justify-end gap-2 pb-4">
            <Button type="button" variant="outline" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting || mutation.isPending}>
              {isEdit ? "Save" : "Create product"}
            </Button>
          </div>
        </form>

        <ProductPreview
          name={watchedName.trim()}
          line={(watch("short_description") ?? "").trim()}
          photo={firstPhoto}
          selling={Number(watchedSelling) || 0}
          was={Number(watchedCompareAt) || 0}
          cost={Number(watchedCost) || 0}
          vatIncluded={!!watch("tax_inclusive")}
        />
      </div>
    </div>
  );
}
