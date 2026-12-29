import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CirclePause, CirclePlay, ImagePlus, Pencil, Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { brandsApi, categoriesApi, productsApi, unitsApi } from "@/api/services/products";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Fact } from "@/components/ui/Fact";
import { Figure, Figures } from "@/components/ui/Figures";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { Can } from "@/permissions/Can";
import { formatDateTime, formatMoney, formatNumber, resolveMediaUrl } from "@/utils/format";
import { BarcodeLabelPrintModal, type PrintableLabelTarget } from "./BarcodeLabelPrintModal";
import { ProductImagesManager } from "./ProductImagesManager";
import { ProductVariantsTab } from "./ProductVariantsTab";
import { ProductWebsiteTab } from "./ProductWebsiteTab";

export function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [tab, setTab] = useUrlState("tab", "variants", "list");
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
      push({ variant: "success", title: "Saved" });
    },
  });

  // The same answer the sizes tab shows for all warehouses.
  const { data: matrix } = useQuery({ queryKey: ["product-matrix", id, ""], queryFn: () => productsApi.getMatrix(id!) });

  const categoryName = useMemo(
    () => (categories?.results ?? []).find((c) => c.id === product?.category_id)?.name ?? "",
    [categories, product?.category_id],
  );
  const brandName = useMemo(
    () => (brands?.results ?? []).find((b) => b.id === product?.brand_id)?.name ?? "",
    [brands, product?.brand_id],
  );
  const unitName = useMemo(() => {
    const u = (units?.results ?? []).find((item) => item.id === product?.unit_id);
    return u ? `${u.name} (${u.code})` : "";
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

  const selling = product.status === "active";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={product.name}
        breadcrumbs={[{ label: "Products", to: "/app/products" }, { label: product.name }]}
        description={
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <StatusBadge value={product.status} />
            <span>{[product.sku, categoryName, brandName].filter(Boolean).join(" · ")}</span>
          </span>
        }
        mark={
          <button
            type="button"
            onClick={() => setTab("images")}
            aria-label={product.primary_image ? "See the photos" : "Add a photo"}
            className="flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 text-slate-400 hover:border-slate-400"
          >
            {product.primary_image ? (
              <img src={resolveMediaUrl(product.primary_image.image_url)} alt="" className="h-full w-full object-cover" />
            ) : (
              <ImagePlus className="h-5 w-5" strokeWidth={1.5} />
            )}
          </button>
        }
        action={
          <>
            <Button variant="outline" onClick={() => void handleOpenPrintTags()}>
              <Printer className="h-4 w-4" /> Print tags
            </Button>
            <Can code={PERMISSIONS.product.update}>
              <Button onClick={() => navigate(`/app/products/${id}/edit`)}>
                <Pencil className="h-4 w-4" /> Edit
              </Button>
            </Can>
            <Can code={PERMISSIONS.product.activate}>
              <MoreMenu
                actions={[
                  selling
                    ? { label: "Stop selling it", icon: <CirclePause className="h-4 w-4" />, danger: true, onClick: () => setConfirmDeactivate(true) }
                    : { label: "Start selling it", icon: <CirclePlay className="h-4 w-4" />, onClick: () => toggleActive.mutate() },
                ]}
              />
            </Can>
          </>
        }
      />

      <Figures className="lg:grid-cols-4">
        <Figure
          label="Selling price"
          value={formatMoney(product.selling_price)}
          note={discountPct !== null ? `${discountPct}% off ${formatMoney(product.compare_at_price!)}` : product.tax_inclusive ? "VAT is in it" : "VAT is added"}
        />
        {product.cost_price !== undefined && (
          <Figure
            label="You keep per piece"
            value={marginPct === null ? "-" : formatMoney(String(sellNum - costNum))}
            note={marginPct === null ? "Add what you paid for it" : `${marginPct}% · it cost ${formatMoney(product.cost_price)}`}
            warn={marginPct !== null && marginPct <= 0}
          />
        )}
        <Figure
          label="In stock"
          value={matrix ? formatNumber(matrix.totals.total_on_hand) : "-"}
          note={matrix && (Number(matrix.totals.total_reserved) > 0 ? `${formatNumber(matrix.totals.total_reserved)} kept for orders` : "all free to sell")}
        />
        <Figure
          label="Sizes and colors"
          value={matrix ? String(matrix.totals.total_variants) : "-"}
          note={
            matrix &&
            (matrix.totals.out_of_stock_variants > 0
              ? `${matrix.totals.out_of_stock_variants} sold out`
              : matrix.totals.low_stock_variants > 0
                ? `${matrix.totals.low_stock_variants} running low`
                : matrix.totals.total_variants > 0
                  ? "all in stock"
                  : "sold as one piece")
          }
          tone={matrix?.totals.out_of_stock_variants ? "bad" : matrix?.totals.low_stock_variants ? "warn" : undefined}
        />
      </Figures>

      <Tabs
        items={[
          { key: "variants", label: "Sizes & stock" },
          { key: "images", label: "Photos", count: product.images.length },
          { key: "overview", label: "Details" },
          { key: "website", label: "Website" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "variants" && <ProductVariantsTab product={product} />}

      {tab === "overview" && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[3fr_2fr]">
          <Card>
            <CardHeader title="What it is" />
            <CardBody className="flex flex-col gap-5">
              {product.short_description || product.description ? (
                <div className="flex max-w-[65ch] flex-col gap-2 text-sm">
                  {product.short_description && <p className="font-medium text-slate-900">{product.short_description}</p>}
                  {product.description && <p className="whitespace-pre-line text-slate-600">{product.description}</p>}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No description yet. The website shows it under the photos, so two honest lines help.</p>
              )}
              {product.attributes.length > 0 && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
                  {product.attributes.map((a) => (
                    <Fact key={a.attribute_code} label={a.attribute_name} value={String(a.value)} />
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="In your books" />
            <CardBody className="grid grid-cols-2 gap-x-4 gap-y-4">
              <Fact label="SKU" value={product.sku} />
              <Fact label="Barcode" value={product.barcode} />
              <Fact label="Category" value={categoryName} />
              <Fact label="Brand" value={brandName} />
              <Fact label="Counted in" value={unitName} />
              <Fact label="Added" value={formatDateTime(product.created_at)} />
              <Fact label="Last changed" value={formatDateTime(product.updated_at)} />
            </CardBody>
          </Card>
        </div>
      )}

      {tab === "images" && (
        <ProductImagesManager productId={product.id} productName={product.name} images={product.images} />
      )}

      {tab === "website" && <ProductWebsiteTab key={product.updated_at} product={product} />}

      <ConfirmDialog
        open={confirmDeactivate}
        title={`Stop selling ${product.name}?`}
        description="It disappears from the counter, from new orders and from the website. Its stock and its past orders stay, and you can start again any time."
        confirmLabel="Stop selling"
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
