import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Layers, Package, Pencil, Printer, Shirt, Tag } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { brandsApi, categoriesApi, productsApi, unitsApi } from "@/api/services/products";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import { formatDateTime, formatMoney, resolveMediaUrl } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";
import { BarcodeLabelPrintModal, type PrintableLabelTarget } from "./BarcodeLabelPrintModal";
import { ProductImagesManager } from "./ProductImagesManager";
import { ProductVariantsTab } from "./ProductVariantsTab";
import { ProductWebsiteTab } from "./ProductWebsiteTab";

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [tab, setTab] = useState("variants");
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [printTargets, setPrintTargets] = useState<PrintableLabelTarget[] | null>(null);

  const { data: product, isLoading } = useQuery({
    queryKey: ["products", id],
    queryFn: () => productsApi.get(id!),
  });

  const { data: categories } = useQuery({
    queryKey: ["categories", "options"],
    queryFn: () => categoriesApi.list({ page_size: 200 }),
  });
  const { data: brands } = useQuery({
    queryKey: ["brands", "options"],
    queryFn: () => brandsApi.list({ page_size: 200 }),
  });
  const { data: units } = useQuery({
    queryKey: ["units", "options"],
    queryFn: () => unitsApi.list({ page_size: 200 }),
  });

  const toggleActive = useMutation({
    mutationFn: () => (product?.status === "active" ? productsApi.deactivate(id!) : productsApi.activate(id!)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["products", id] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      setConfirmDeactivate(false);
      push({ variant: "success", title: "Product status updated" });
    },
  });

  const categoryName = useMemo(
    () => (categories?.results ?? []).find((c) => c.id === product?.category_id)?.name ?? "Uncategorized",
    [categories, product?.category_id],
  );
  const brandName = useMemo(
    () => (brands?.results ?? []).find((b) => b.id === product?.brand_id)?.name ?? "No brand",
    [brands, product?.brand_id],
  );
  const unitName = useMemo(() => {
    const u = (units?.results ?? []).find((item) => item.id === product?.unit_id);
    return u ? `${u.name} (${u.code})` : "Not set";
  }, [units, product?.unit_id]);

  const handleOpenPrintTags = async () => {
    if (!product) return;
    if (product.has_variants) {
      try {
        const matrix = await productsApi.getMatrix(product.id);
        if (matrix.variants.length > 0) {
          setPrintTargets(
            matrix.variants.map((v) => ({
              variant_id: v.id,
              product_id: product.id,
              label: v.display_name || `${product.name} — ${v.sku}`,
              sku: v.sku,
              barcode: v.barcode,
              selling_price: v.effective_selling_price,
              on_hand_quantity: Number(v.on_hand_quantity ?? 1),
              default_quantity: 1,
            })),
          );
          return;
        }
      } catch {
        // fall back to product-level tag
      }
    }
    setPrintTargets([
      {
        variant_id: null,
        product_id: product.id,
        label: product.name,
        sku: product.sku,
        barcode: product.barcode,
        selling_price: product.selling_price,
        default_quantity: 1,
      },
    ]);
  };

  if (isLoading || !product) return <FullPageSpinner />;

  const costNum = Number(product.cost_price ?? 0);
  const sellNum = Number(product.selling_price ?? 0);
  const compareNum = Number(product.compare_at_price ?? 0);
  const marginPct = costNum > 0 && sellNum > 0 ? Math.round(((sellNum - costNum) / sellNum) * 100) : null;
  const discountPct = compareNum > sellNum && sellNum > 0 ? Math.round(((compareNum - sellNum) / compareNum) * 100) : null;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={product.name}
        breadcrumbs={[{ label: "Catalog", to: "/app/products" }, { label: product.name }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => void handleOpenPrintTags()}>
              <Printer className="h-4 w-4" /> Print Hangtags
            </Button>
            <Can code={PERMISSIONS.productMedia.manage}>
              <Button variant="outline" onClick={() => setTab("images")}>
                <ImagePlus className="h-4 w-4" /> Photos ({product.images.length})
              </Button>
            </Can>
            <Can code={PERMISSIONS.product.update}>
              <Button variant="outline" onClick={() => navigate(`/app/products/${id}/edit`)}>
                <Pencil className="h-4 w-4" /> Edit Style
              </Button>
            </Can>
            <Can code={PERMISSIONS.product.activate}>
              <Button
                variant={product.status === "active" ? "outline" : "primary"}
                onClick={() => (product.status === "active" ? setConfirmDeactivate(true) : toggleActive.mutate())}
              >
                {product.status === "active" ? "Deactivate" : "Activate"}
              </Button>
            </Can>
          </div>
        }
      />

      <Card>
        <CardBody className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <button
              type="button"
              onClick={() => setTab("images")}
              title="Manage product photos"
              className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-xs"
            >
              {product.primary_image ? (
                <img
                  src={resolveMediaUrl(product.primary_image.image_url)}
                  alt={product.primary_image.alt_text || product.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Package className="h-7 w-7 text-slate-400" />
                </div>
              )}
              <div className="absolute inset-0 flex items-center justify-center bg-slate-900/50 opacity-0 transition-opacity group-hover:opacity-100">
                <ImagePlus className="h-5 w-5 text-white" />
              </div>
            </button>

            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge status={statusVariant(product.status)}>{product.status}</Badge>
                {product.has_variants ? (
                  <Badge status="info">Size × Color Matrix</Badge>
                ) : (
                  <Badge status="neutral">Single SKU</Badge>
                )}
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
                  SKU: {product.sku}
                </span>
                {product.barcode && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-500">
                    Barcode: {product.barcode}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Tag className="h-3.5 w-3.5 text-slate-400" />
                  <strong className="text-slate-800">{categoryName}</strong>
                </span>
                <span className="text-slate-300">•</span>
                <span>
                  Brand: <strong className="text-slate-800">{brandName}</strong>
                </span>
                <span className="text-slate-300">•</span>
                <span>
                  Unit: <strong className="text-slate-800">{unitName}</strong>
                </span>
              </div>

              {product.attributes.length > 0 && (
                <div className="mt-0.5 flex flex-wrap gap-1.5">
                  {product.attributes.map((a) => (
                    <span
                      key={a.attribute_code}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] text-slate-700"
                    >
                      <span className="text-slate-400">{a.attribute_name}:</span>
                      <span className="font-medium">{String(a.value)}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Selling Price</p>
              <p className="mt-0.5 text-lg font-semibold text-slate-900">{formatMoney(product.selling_price)}</p>
              {discountPct !== null && (
                <p className="text-[11px] font-medium text-amber-600">
                  {discountPct}% off {formatMoney(product.compare_at_price!)}
                </p>
              )}
            </div>
            {product.cost_price !== undefined && (
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Cost &amp; Margin</p>
                <p className="mt-0.5 text-lg font-semibold text-slate-800">{formatMoney(product.cost_price)}</p>
                {marginPct !== null && (
                  <p className="text-[11px] font-medium text-emerald-600">{marginPct}% gross margin</p>
                )}
              </div>
            )}
            <div className="col-span-2 sm:col-span-1">
              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Tax Mode</p>
              <p className="mt-0.5 text-sm font-medium text-slate-800">
                {product.tax_inclusive ? "Tax Inclusive" : "Tax Exclusive"}
              </p>
              <p className="text-[11px] text-slate-400">Updated {formatDateTime(product.updated_at)}</p>
            </div>
          </div>
        </CardBody>
      </Card>

      <Tabs
        items={[
          { key: "variants", label: "Size × Color Matrix & Variants" },
          { key: "overview", label: "Style Details" },
          { key: "images", label: "Lookbook Photos", count: product.images.length },
          { key: "attributes", label: "Clothing Specs", count: product.attributes.length },
          { key: "website", label: "Website" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "variants" && <ProductVariantsTab product={product} />}

      {tab === "overview" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Style Information" />
            <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Base SKU" value={product.sku} />
              <Field label="Barcode" value={product.barcode || "—"} />
              <Field label="Category" value={categoryName} />
              <Field label="Brand / Label" value={brandName} />
              <Field label="Unit of Measure" value={unitName} />
              <Field label="Variant Mode" value={product.has_variants ? "Size × Color Matrix" : "Single SKU"} />
              <Field label="Created" value={formatDateTime(product.created_at)} />
              <Field label="Last Updated" value={formatDateTime(product.updated_at)} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Pricing & Descriptions" />
            <CardBody className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {product.cost_price !== undefined && <Field label="Cost Price" value={formatMoney(product.cost_price)} />}
                <Field label="Selling Price" value={formatMoney(product.selling_price)} />
                <Field
                  label="Compare-at Price"
                  value={product.compare_at_price ? formatMoney(product.compare_at_price) : "—"}
                />
              </div>
              <Field label="Short Tagline" value={product.short_description || "No tagline provided."} />
              <Field label="Description & Care Notes" value={product.description || "No description provided."} />
            </CardBody>
          </Card>
        </div>
      )}

      {tab === "images" && (
        <ProductImagesManager productId={product.id} productName={product.name} images={product.images} />
      )}

      {tab === "website" && <ProductWebsiteTab key={product.updated_at} product={product} />}

      {tab === "attributes" && (
        <Card>
          <CardHeader
            title="Clothing Specifications"
            description="Fabric, fit, season, collection, and occasion details assigned to this style."
            action={
              <Can code={PERMISSIONS.product.update}>
                <Button size="sm" variant="outline" onClick={() => navigate(`/app/products/${id}/edit`)}>
                  <Pencil className="h-3.5 w-3.5" /> Edit Specifications
                </Button>
              </Can>
            }
          />
          <CardBody>
            {product.attributes.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
                <Shirt className="h-8 w-8 text-slate-300" />
                <p className="text-sm font-medium text-slate-700">No clothing specifications assigned yet</p>
                <p className="text-xs text-slate-500">
                  Edit this style to tag its Fabric, Fit, Season, Gender, or Occasion.
                </p>
                <Can code={PERMISSIONS.product.update}>
                  <Button size="sm" variant="outline" className="mt-1" onClick={() => navigate(`/app/products/${id}/edit`)}>
                    <Layers className="h-3.5 w-3.5" /> Assign Specs
                  </Button>
                </Can>
              </div>
            ) : (
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {product.attributes.map((a) => (
                  <div
                    key={a.attribute_code}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                  >
                    <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                      {a.attribute_name}
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-800">{String(a.value)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </CardBody>
        </Card>
      )}

      <ConfirmDialog
        open={confirmDeactivate}
        title="Deactivate style?"
        description={`"${product.name}" will no longer be available for sale in POS or Sales Orders until reactivated.`}
        confirmLabel="Deactivate"
        loading={toggleActive.isPending}
        onConfirm={() => toggleActive.mutate()}
        onCancel={() => setConfirmDeactivate(false)}
      />

      {printTargets && (
        <BarcodeLabelPrintModal
          open={Boolean(printTargets)}
          onClose={() => setPrintTargets(null)}
          productId={product.id}
          targets={printTargets}
        />
      )}
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-0.5 text-sm text-slate-800">{value}</p>
    </div>
  );
}
