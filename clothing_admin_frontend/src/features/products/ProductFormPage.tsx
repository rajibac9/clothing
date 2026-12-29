import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Barcode,
  CheckCircle2,
  ImagePlus,
  Link2,
  Shirt,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  UploadCloud,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useParams } from "react-router-dom";
import { z } from "zod";

import { attributesApi, productsApi } from "@/api/services/products";
import { Skeleton } from "@/components/ui/Skeleton";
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
import { formatMoney } from "@/utils/format";
import { ProductImagesManager } from "./ProductImagesManager";
import { useProductReferenceOptions } from "./useProductReferenceOptions";

const schema = z.object({
  name: z.string().min(1, "Style / product name is required.").max(255),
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

function generateSkuFromName(name: string): string {
  const words = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  const prefix = words.length > 0 ? words.slice(0, 3).map((w) => w.slice(0, 4)).join("-") : "STYLE";
  const rand = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${rand}`;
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

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [uploadMode, setUploadMode] = useState<"file" | "url">("file");
  const [isDragging, setIsDragging] = useState(false);
  const [pendingUrl, setPendingUrl] = useState("");
  const [pendingAltText, setPendingAltText] = useState("");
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
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { status: "active" } });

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

  const pricingMetrics = useMemo(() => {
    const cost = Number(watchedCost);
    const sell = Number(watchedSelling);
    const compare = Number(watchedCompareAt);
    const profit = Number.isFinite(cost) && Number.isFinite(sell) && sell > 0 && cost > 0 ? sell - cost : null;
    const margin = profit !== null && sell > 0 ? Math.round((profit / sell) * 100) : null;
    const discountPct =
      Number.isFinite(compare) && Number.isFinite(sell) && compare > sell && sell > 0
        ? Math.round(((compare - sell) / compare) * 100)
        : null;
    return { profit, margin, discountPct };
  }, [watchedCost, watchedSelling, watchedCompareAt]);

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
        altText: pendingAltText.trim(),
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
    setPendingAltText("");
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
          altText: pendingAltText.trim(),
          isPrimary: !hasPrimary,
        },
      ];
    });
    setPendingUrl("");
    setPendingAltText("");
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

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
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
        title: isEdit ? "Style updated" : "Style created",
        description: isEdit ? undefined : "Now generate its Size × Color variants or print barcode hangtags.",
      });
      navigate(`/app/products/${saved.id}`);
    },
    onError: (err) => {
      const fieldErrors = fieldErrorsFrom(err);
      for (const [field, message] of Object.entries(fieldErrors)) {
        setError(field as keyof FormValues, { message });
      }
      if (Object.keys(fieldErrors).length === 0) {
        push({ variant: "error", title: "Couldn't save style", description: friendlyErrorMessage(err) });
      }
    },
  });

  // Never an empty form for a record that did not load: saving it would wipe the record.
  if (isEdit && !product) return <FullPageSpinner />;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <PageHeader
        title={isEdit ? `Edit "${product?.name ?? "Style"}"` : "Add New Clothing Style"}
        description={
          isEdit
            ? "Update style details, clothing specifications, lookbook photos, and pricing."
            : "Create a style first, then generate its Size × Color variants and barcode hangtags on the next screen."
        }
        breadcrumbs={[{ label: "Catalog", to: "/app/products" }, { label: isEdit ? "Edit Style" : "New Style" }]}
      />

      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="flex flex-col gap-5">
        <Card>
          <CardHeader
            title="Style Identity & Classification"
            description="Name, SKU, barcode, category, brand, and unit of measure."
          />
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                label="Style / Product Name"
                required
                placeholder="e.g. Floral Chiffon Party Dress, Slim Fit Linen Shirt"
                error={errors.name?.message}
                {...register("name")}
              />
            </div>

            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Base SKU"
                  required
                  placeholder="e.g. FCPD-101"
                  error={errors.sku?.message}
                  {...register("sku")}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                title="Auto-generate SKU from style name"
                onClick={() => setValue("sku", generateSkuFromName(watchedName), { shouldValidate: true })}
              >
                <Sparkles className="h-4 w-4 text-brand-600" /> Auto
              </Button>
            </div>

            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Barcode (Optional)"
                  placeholder="13-digit EAN barcode"
                  error={errors.barcode?.message}
                  {...register("barcode")}
                />
              </div>
              <Button
                type="button"
                variant="outline"
                title="Generate 13-digit barcode"
                onClick={() => setValue("barcode", generateEan13Barcode(), { shouldValidate: true })}
              >
                <Barcode className="h-4 w-4 text-brand-600" /> Gen
              </Button>
            </div>

            <Select
              label="Category"
              placeholder="Select category"
              options={categoryOptions}
              {...register("category_id")}
            />
            <Select label="Brand / Label" placeholder="Select brand" options={brandOptions} {...register("brand_id")} />
            <Select label="Unit of Measure" placeholder="Select unit (e.g. Piece)" options={unitOptions} {...register("unit_id")} />
            {!isEdit && (
              <Select
                label="Initial Status"
                options={[
                  { value: "active", label: "Active — Ready for sale" },
                  { value: "draft", label: "Draft — Hidden from POS & sales" },
                ]}
                {...register("status")}
              />
            )}

            <div className="sm:col-span-2">
              <Input
                label="Short Tagline (Optional)"
                placeholder="e.g. Lightweight festive wear with hand-embroidered neckline"
                {...register("short_description")}
              />
            </div>
            <div className="sm:col-span-2">
              <Textarea
                label="Full Description & Care Notes (Optional)"
                placeholder="Fabric details, wash care, styling notes..."
                {...register("description")}
              />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Clothing Specifications"
            description="Tag fabric, fit, season, collection, and occasion for easy filtering and staff reference."
            action={
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => navigate("/app/products/attributes")}
              >
                <Shirt className="h-3.5 w-3.5" /> Manage Specs
              </Button>
            }
          />
          <CardBody>
            {!specAttrsData ? (
              <Skeleton className="h-16" />
            ) : specAttributes.length === 0 ? (
              <p className="text-xs text-slate-500">
                No clothing specification attributes configured yet. Visit{" "}
                <button
                  type="button"
                  onClick={() => navigate("/app/products/attributes")}
                  className="font-medium text-brand-600 hover:underline"
                >
                  Size &amp; Color Setup
                </button>{" "}
                and click <strong>Seed Clothing Specs</strong> to enable Fabric, Fit, Season, Gender, and Occasion.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                        placeholder={`Select ${attr.name}`}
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
              </div>
            )}
          </CardBody>
        </Card>

        {isEdit && product ? (
          <ProductImagesManager productId={product.id} productName={product.name} images={product.images} />
        ) : (
          canManageMedia && (
            <Card>
              <CardHeader
                title="Lookbook & Product Photos"
                description="Upload photos or link external image URLs. Pick a primary thumbnail for POS and catalog listings."
                action={
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      onClick={() => setUploadMode("file")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                        uploadMode === "file"
                          ? "bg-surface text-slate-900 "
                          : "text-slate-600 hover:text-slate-900",
                      )}
                    >
                      <UploadCloud className="h-3.5 w-3.5" /> Upload File
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadMode("url")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                        uploadMode === "url"
                          ? "bg-surface text-slate-900 "
                          : "text-slate-600 hover:text-slate-900",
                      )}
                    >
                      <Link2 className="h-3.5 w-3.5" /> Image URL
                    </button>
                  </div>
                }
              />
              <CardBody className="flex flex-col gap-4">
                <div className="max-w-md">
                  <Input
                    label="Caption / View Label (Optional)"
                    placeholder="e.g. Front lookbook shot, Fabric close-up"
                    value={pendingAltText}
                    onChange={(e) => setPendingAltText(e.target.value)}
                  />
                </div>

                {uploadMode === "file" ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={cn(
                      "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors",
                      isDragging
                        ? "border-brand-500 bg-brand-50/50"
                        : "border-slate-300 bg-slate-50/60 hover:border-brand-400 hover:bg-slate-50",
                    )}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      className="hidden"
                      onChange={(e) => e.target.files && addPendingFiles(e.target.files)}
                    />
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-surface  ring-1 ring-slate-200">
                      <ImagePlus className="h-5 w-5 text-brand-600" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        <span className="text-brand-600 underline-offset-2 hover:underline">Click to browse</span> or drag
                        and drop clothing photos
                      </p>
                      <p className="mt-1 text-xs text-slate-500">JPG, PNG, WEBP, or GIF up to 5 MB each</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <Input
                        label="External Image URL"
                        type="url"
                        placeholder="https://example.com/images/dress.jpg"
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
                      <Link2 className="h-4 w-4" /> Add URL
                    </Button>
                  </div>
                )}

                {pendingImages.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {pendingImages.map((img) => (
                      <div
                        key={img.key}
                        className={cn(
                          "group relative flex flex-col overflow-hidden rounded-xl border bg-surface",
                          img.isPrimary ? "border-brand-500 ring-2 ring-brand-500/20" : "border-slate-200",
                        )}
                      >
                        <div className="relative aspect-square w-full overflow-hidden bg-slate-100">
                          <img src={img.previewUrl} alt={img.altText} className="h-full w-full object-cover" />
                          {img.isPrimary && (
                            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-medium text-on-fill ">
                              <CheckCircle2 className="h-3 w-3" /> Primary
                            </span>
                          )}
                          <button
                            type="button"
                            title="Remove image"
                            onClick={() => removePendingImage(img.key)}
                            className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg bg-danger-600/90 text-on-fill hover:bg-danger-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-1 p-2">
                          <span className="truncate text-xs text-slate-600">
                            {img.altText || (img.file ? img.file.name : "External URL")}
                          </span>
                          {!img.isPrimary && (
                            <button
                              type="button"
                              onClick={() => setPendingPrimary(img.key)}
                              className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-brand-600 hover:bg-brand-50"
                            >
                              <Star className="h-3 w-3" /> Primary
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          )
        )}

        <Card>
          <CardHeader
            title="Pricing & Profit Margin"
            description="Base prices for this style (individual Size/Color variants can override these later)."
          />
          <CardBody className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Cost Price (Purchase)"
                type="number"
                step="0.01"
                placeholder="0.00"
                hint="Private — visible only to authorized roles"
                error={errors.cost_price?.message}
                {...register("cost_price")}
              />
              <Input
                label="Selling Price (MRP / Tag)"
                type="number"
                step="0.01"
                placeholder="0.00"
                required
                error={errors.selling_price?.message}
                {...register("selling_price")}
              />
              <Input
                label="Compare-at Price (Optional)"
                type="number"
                step="0.01"
                placeholder="0.00"
                hint="Shown crossed-out for sale tags"
                error={errors.compare_at_price?.message}
                {...register("compare_at_price")}
              />
            </div>

            {(pricingMetrics.profit !== null || pricingMetrics.discountPct !== null) && (
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                  <TrendingUp className="h-4 w-4 text-success-600" /> Live Margin Preview:
                </span>
                {pricingMetrics.profit !== null && (
                  <span className="text-slate-700">
                    Profit / unit:{" "}
                    <strong className={pricingMetrics.profit >= 0 ? "text-success-700" : "text-danger-600"}>
                      {formatMoney(String(pricingMetrics.profit))}
                    </strong>
                  </span>
                )}
                {pricingMetrics.margin !== null && (
                  <span className="rounded-full bg-success-50 px-2.5 py-0.5 font-semibold text-success-700 ring-1 ring-success-200">
                    {pricingMetrics.margin}% Gross Margin
                  </span>
                )}
                {pricingMetrics.discountPct !== null && (
                  <span className="rounded-full bg-warning-50 px-2.5 py-0.5 font-semibold text-warning-700 ring-1 ring-warning-200">
                    {pricingMetrics.discountPct}% Off Compare-at
                  </span>
                )}
              </div>
            )}

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" {...register("tax_inclusive")} className="h-4 w-4 rounded border-slate-300" />
              Selling price includes tax (MRP inclusive)
            </label>
          </CardBody>
        </Card>

        {mutation.isError && Object.keys(fieldErrorsFrom(mutation.error)).length === 0 && (
          <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>
        )}

        <div className="flex items-center justify-end gap-2 pb-4">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting || mutation.isPending}>
            {isEdit ? "Save Changes" : "Create Style & Configure Variants"}
          </Button>
        </div>
      </form>
    </div>
  );
}
