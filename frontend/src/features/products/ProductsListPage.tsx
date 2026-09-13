import { useQuery } from "@tanstack/react-query";
import { Package, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { productsApi } from "@/api/services/products";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { SearchInput } from "@/components/ui/SearchInput";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useListState } from "@/hooks/useListState";
import type { Product } from "@/types/products";
import { formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function ProductsListPage() {
  const navigate = useNavigate();
  const list = useListState("name");

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["products", list.params],
    queryFn: () => productsApi.list(list.params),
    placeholderData: (prev) => prev,
  });

  const columns: Column<Product>[] = [
    {
      key: "name",
      header: "Product",
      sortable: true,
      render: (p) => (
        <div className="flex items-center gap-3">
          {p.primary_image ? (
            <img src={p.primary_image.image_url} alt="" className="h-9 w-9 rounded-md object-cover" />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-100">
              <Package className="h-4 w-4 text-slate-400" />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">{p.name}</p>
            <p className="truncate text-xs text-slate-500">{p.sku}</p>
          </div>
        </div>
      ),
    },
    { key: "product_type", header: "Type", render: (p) => <span className="capitalize">{p.product_type}</span> },
    {
      key: "selling_price",
      header: "Price",
      sortable: true,
      render: (p) => formatMoney(p.selling_price),
    },
    {
      key: "has_variants",
      header: "Variants",
      render: (p) => (p.has_variants ? <Badge status="info">Has variants</Badge> : <span className="text-slate-400">-</span>),
    },
    {
      key: "status",
      header: "Status",
      render: (p) => <Badge status={statusVariant(p.status)}>{p.status}</Badge>,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Products"
        description="Manage your product catalog across every category."
        action={
          <Can code={PERMISSIONS.product.create}>
            <Button onClick={() => navigate("/app/products/new")}>
              <Plus className="h-4 w-4" /> Add Product
            </Button>
          </Can>
        }
      />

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
        emptyTitle="No products yet"
        emptyDescription="Add your first product to start managing inventory."
        emptyAction={
          <Can code={PERMISSIONS.product.create}>
            <Button onClick={() => navigate("/app/products/new")}>
              <Plus className="h-4 w-4" /> Add Product
            </Button>
          </Can>
        }
        toolbar={<SearchInput value={list.search} onChange={list.setSearch} placeholder="Search by name, SKU, barcode..." />}
      />
    </div>
  );
}
