import { useQuery } from "@tanstack/react-query";
import { Grid3X3, Layers, Package, Pencil, Plus, Printer, RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { brandsApi, categoriesApi, productsApi } from "@/api/services/products";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { SearchInput } from "@/components/ui/SearchInput";
import { PERMISSIONS } from "@/constants/permissions";
import { BarcodeLabelPrintModal, type PrintableLabelTarget } from "@/features/products/BarcodeLabelPrintModal";
import { useListState } from "@/hooks/useListState";
import { Can } from "@/permissions/Can";
import type { Product } from "@/types/products";
import { formatMoney, resolveMediaUrl } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

function computeMarginPercent(cost?: string, selling?: string): number | null {
  const c = Number(cost);
  const s = Number(selling);
  if (!Number.isFinite(c) || !Number.isFinite(s) || s <= 0 || c <= 0) return null;
  return Math.round(((s - c) / s) * 100);
}

export function ProductsListPage() {
  const navigate = useNavigate();
  const list = useListState("name");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [printProduct, setPrintProduct] = useState<{
    productId: string;
    targets: PrintableLabelTarget[];
  } | null>(null);

  const { data: categories } = useQuery({
    queryKey: ["categories", "options"],
    queryFn: () => categoriesApi.list({ page_size: 200 }),
  });
  const { data: brands } = useQuery({
    queryKey: ["brands", "options"],
    queryFn: () => brandsApi.list({ page_size: 200 }),
  });

  const params = {
    ...list.params,
    ...(categoryId ? { category: categoryId } : {}),
    ...(brandId ? { brand: brandId } : {}),
    ...(statusFilter ? { status: statusFilter } : {}),
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["products", params],
    queryFn: () => productsApi.list(params),
    placeholderData: (prev) => prev,
  });

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories?.results ?? []) map.set(c.id, c.name);
    return map;
  }, [categories]);

  const brandMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of brands?.results ?? []) map.set(b.id, b.name);
    return map;
  }, [brands]);

  const hasActiveFilters = Boolean(list.search || categoryId || brandId || statusFilter);

  const clearFilters = () => {
    list.setSearch("");
    setCategoryId("");
    setBrandId("");
    setStatusFilter("");
    list.setPage(1);
  };

  const handlePrintProduct = async (e: React.MouseEvent, p: Product) => {
    e.stopPropagation();
    try {
      const matrix = await productsApi.getMatrix(p.id);
      if (matrix.variants.length > 0) {
        setPrintProduct({
          productId: p.id,
          targets: matrix.variants.map((v) => ({
            variant_id: v.id,
            product_id: p.id,
            label: v.display_name || `${p.name} — ${v.sku}`,
            sku: v.sku,
            barcode: v.barcode,
            selling_price: v.effective_selling_price,
            on_hand_quantity: Number(v.on_hand_quantity ?? 1),
            default_quantity: 1,
          })),
        });
      } else {
        setPrintProduct({
          productId: p.id,
          targets: [
            {
              variant_id: null,
              product_id: p.id,
              label: p.name,
              sku: p.sku,
              barcode: p.barcode,
              selling_price: p.selling_price,
              default_quantity: 1,
            },
          ],
        });
      }
    } catch {
      setPrintProduct({
        productId: p.id,
        targets: [
          {
            variant_id: null,
            product_id: p.id,
            label: p.name,
            sku: p.sku,
            barcode: p.barcode,
            selling_price: p.selling_price,
            default_quantity: 1,
          },
        ],
      });
    }
  };

  const rows = data?.results ?? [];
  const activeOnPage = rows.filter((p) => p.status === "active").length;
  const matrixOnPage = rows.filter((p) => p.has_variants).length;
  const draftOrInactiveOnPage = rows.filter((p) => p.status !== "active").length;

  const columns: Column<Product>[] = [
    {
      key: "name",
      header: "Style / Product",
      sortable: true,
      render: (p) => (
        <div className="flex items-center gap-3">
          {p.primary_image ? (
            <img
              src={resolveMediaUrl(p.primary_image.image_url)}
              alt={p.primary_image.alt_text || p.name}
              className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50">
              <Package className="h-5 w-5 text-slate-400" />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">{p.name}</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span className="font-mono text-[11px]">{p.sku}</span>
              {p.barcode && <span className="text-slate-300">•</span>}
              {p.barcode && <span className="font-mono text-[11px] text-slate-400">{p.barcode}</span>}
              {p.attributes?.slice(0, 2).map((a) => (
                <span
                  key={a.attribute_code}
                  className="rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-medium text-slate-600"
                >
                  {String(a.value)}
                </span>
              ))}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: "category_id",
      header: "Category / Brand",
      render: (p) => {
        const catName = p.category_id ? categoryMap.get(p.category_id) : undefined;
        const brandName = p.brand_id ? brandMap.get(p.brand_id) : undefined;
        return (
          <div className="text-xs">
            <p className="font-medium text-slate-800">{catName || "Uncategorized"}</p>
            <p className="text-slate-400">{brandName || "No brand"}</p>
          </div>
        );
      },
    },
    {
      key: "selling_price",
      header: "Price & Margin",
      sortable: true,
      render: (p) => {
        const margin = computeMarginPercent(p.cost_price, p.selling_price);
        return (
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-semibold text-slate-900">{formatMoney(p.selling_price)}</span>
              {p.compare_at_price && Number(p.compare_at_price) > Number(p.selling_price) && (
                <span className="text-xs text-slate-400 line-through">{formatMoney(p.compare_at_price)}</span>
              )}
            </div>
            {margin !== null && (
              <p className="text-[11px] font-medium text-emerald-600">{margin}% margin</p>
            )}
          </div>
        );
      },
    },
    {
      key: "has_variants",
      header: "Sizing & Variants",
      render: (p) =>
        p.has_variants ? (
          <Badge status="info">Size × Color Matrix</Badge>
        ) : (
          <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
            Single SKU
          </span>
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (p) => <Badge status={statusVariant(p.status)}>{p.status}</Badge>,
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (p) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <Button size="sm" variant="outline" onClick={() => navigate(`/app/products/${p.id}`)}>
            <Grid3X3 className="h-3.5 w-3.5" /> Matrix
          </Button>
          <Can code={PERMISSIONS.product.update}>
            <Button
              size="sm"
              variant="ghost"
              title="Edit product"
              onClick={() => navigate(`/app/products/${p.id}/edit`)}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          </Can>
          <Button
            size="sm"
            variant="ghost"
            title="Print barcode hangtags"
            onClick={(e) => void handlePrintProduct(e, p)}
          >
            <Printer className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Clothing Catalog"
        description="Manage styles, Size × Color variant matrices, pricing margins, lookbook photos, and barcode hangtags."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Can code={PERMISSIONS.attribute.view}>
              <Button variant="outline" onClick={() => navigate("/app/products/attributes")}>
                <Layers className="h-4 w-4" /> Size &amp; Color Setup
              </Button>
            </Can>
            <Can code={PERMISSIONS.product.create}>
              <Button onClick={() => navigate("/app/products/new")}>
                <Plus className="h-4 w-4" /> Add Style
              </Button>
            </Can>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Total Styles" value={data?.count ?? 0} hint="Matching current filters" />
        <KpiCard label="Active (This Page)" value={activeOnPage} hint="Available in POS & Sales" accent="text-emerald-600" />
        <KpiCard label="Size × Color Matrix" value={matrixOnPage} hint="Multi-variant clothing styles" accent="text-brand-600" />
        <KpiCard label="Draft / Inactive" value={draftOrInactiveOnPage} hint="Hidden from checkout" accent="text-slate-600" />
      </div>

      <DataTable
        columns={columns}
        rows={data?.results}
        rowKey={(p) => p.id}
        isLoading={isLoading}
        isError={isError}
        error={error}
        count={data?.count ?? 0}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.setPage}
        ordering={list.ordering}
        onSort={list.toggleOrdering}
        onRowClick={(p) => navigate(`/app/products/${p.id}`)}
        emptyTitle={hasActiveFilters ? "No styles match your filters" : "No clothing styles yet"}
        emptyDescription={
          hasActiveFilters
            ? "Try clearing or adjusting your search, category, brand, or status filter."
            : "Add your first clothing style to build its Size × Color matrix and print barcode hangtags."
        }
        emptyAction={
          hasActiveFilters ? (
            <Button variant="outline" onClick={clearFilters}>
              <RotateCcw className="h-4 w-4" /> Clear Filters
            </Button>
          ) : (
            <Can code={PERMISSIONS.product.create}>
              <Button onClick={() => navigate("/app/products/new")}>
                <Plus className="h-4 w-4" /> Add Style
              </Button>
            </Can>
          )
        }
        toolbar={
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput
              value={list.search}
              onChange={list.setSearch}
              placeholder="Search by style name, SKU, barcode..."
            />
            <Select
              placeholder="All Categories"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                list.setPage(1);
              }}
              options={(categories?.results ?? []).map((c) => ({ value: c.id, label: c.name }))}
            />
            <Select
              placeholder="All Brands"
              value={brandId}
              onChange={(e) => {
                setBrandId(e.target.value);
                list.setPage(1);
              }}
              options={(brands?.results ?? []).map((b) => ({ value: b.id, label: b.name }))}
            />
            <Select
              placeholder="All Statuses"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                list.setPage(1);
              }}
              options={[
                { value: "active", label: "Active" },
                { value: "draft", label: "Draft" },
                { value: "inactive", label: "Inactive" },
                { value: "archived", label: "Archived" },
              ]}
            />
            {hasActiveFilters && (
              <Button size="sm" variant="ghost" onClick={clearFilters}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </Button>
            )}
          </div>
        }
      />

      {printProduct && (
        <BarcodeLabelPrintModal
          open={Boolean(printProduct)}
          onClose={() => setPrintProduct(null)}
          productId={printProduct.productId}
          targets={printProduct.targets}
        />
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  accent = "text-slate-900",
}: {
  label: string;
  value: number;
  hint: string;
  accent?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${accent}`}>{value}</p>
      <p className="mt-0.5 text-[11px] text-slate-400">{hint}</p>
    </div>
  );
}
