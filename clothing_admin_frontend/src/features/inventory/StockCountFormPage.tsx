import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { inventoryApi } from "@/api/services/inventory";
import { PageHeader } from "@/components/layout/PageHeader";
import { PiecePhoto } from "@/components/patterns/PieceName";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/Field";
import { SearchInput } from "@/components/ui/SearchInput";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { useWarehouses } from "@/hooks/useWarehouses";
import type { InventoryBalance } from "@/types/inventory";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatNumber } from "@/utils/format";

/** Everything kept in one place. The server gives a hundred at a time. */
async function everythingIn(warehouse: string): Promise<InventoryBalance[]> {
  const first = await inventoryApi.listBalances({ warehouse, page_size: 100, page: 1 });
  const pages = Math.ceil(first.count / 100);
  const rest: InventoryBalance[] = [];
  for (let page = 2; page <= pages; page++) rest.push(...(await inventoryApi.listBalances({ warehouse, page_size: 100, page })).results);
  return [...first.results, ...rest];
}

/** Choose the place and the products; the counting itself is the next page. */
export function StockCountFormPage() {
  const navigate = useNavigate();
  const { push } = useToast();
  const { options, first } = useWarehouses();
  const [picked, setPicked] = useState("");
  const [notes, setNotes] = useState("");
  const [search, setSearch] = useState("");
  const [left, setLeft] = useState<Set<string>>(new Set());
  const warehouse = picked || first;
  const { data, error } = useQuery({ queryKey: ["count-choices", warehouse], queryFn: () => everythingIn(warehouse), enabled: !!warehouse });

  const products = useMemo(() => {
    const byProduct = new Map<string, { id: string; name: string; image?: string | null; rows: InventoryBalance[] }>();
    for (const row of data ?? []) {
      const known = byProduct.get(row.product_id);
      if (known) known.rows.push(row);
      else byProduct.set(row.product_id, { id: row.product_id, name: row.product_base_name ?? row.product_name, image: row.image_url, rows: [row] });
    }
    return [...byProduct.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [data]);
  const chosen = products.filter((p) => !left.has(p.id));
  const items = chosen.flatMap((p) => p.rows);
  const shown = products.filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()) || p.rows.some((r) => r.sku.toLowerCase().includes(search.trim().toLowerCase())));

  const start = useMutation({
    mutationFn: () => inventoryApi.createCount({ warehouse_id: warehouse, notes: notes.trim(), items: items.map((r) => (r.variant_id ? { variant_id: r.variant_id } : { product_id: r.product_id })) }),
    onSuccess: (count) => navigate(`/app/inventory/counts/${count.id}`),
    onError: (err) => push({ variant: "error", title: "Couldn't start the count", description: friendlyErrorMessage(err) }),
  });

  const toggle = (id: string) =>
    setLeft((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <PageHeader title="New stock count" description="Choose what to count. You write down the numbers on the next page." breadcrumbs={[{ label: "Stock counts", to: "/app/inventory/counts" }, { label: "New" }]} />
      <Card>
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Where"
            options={options}
            value={warehouse}
            onChange={(e) => {
              setPicked(e.target.value);
              setLeft(new Set());
            }}
          />
          <Input label="Note" placeholder="End of the month" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader
          title="What to count"
          action={
            products.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setLeft(chosen.length ? new Set(products.map((p) => p.id)) : new Set())}>
                {chosen.length ? "Choose none" : "Choose all"}
              </Button>
            )
          }
        />
        <CardBody>
          {error ? (
            <EmptyState title="This didn't load" description={friendlyErrorMessage(error)} />
          ) : !data ? (
            <TableSkeleton cols={2} rows={5} />
          ) : !products.length ? (
            <EmptyState title="Nothing is kept here yet" description="Receive stock into this place first." />
          ) : (
            <>
              <SearchInput value={search} onChange={setSearch} placeholder="Find a product or SKU" />
              <ul className="mt-3 max-h-[26rem] divide-y divide-slate-100 overflow-y-auto">
                {shown.map((p) => (
                  <li key={p.id}>
                    <label className="flex cursor-pointer items-center gap-3 py-2 text-sm">
                      <input type="checkbox" checked={!left.has(p.id)} onChange={() => toggle(p.id)} />
                      <PiecePhoto name={p.name} image={p.image} className="h-10 w-8" />
                      <span className="min-w-0 flex-1 truncate font-medium text-slate-900">{p.name}</span>
                      <span className="text-[13px] text-slate-500">{p.rows.length === 1 ? "1 size" : `${p.rows.length} sizes and colors`}</span>
                    </label>
                  </li>
                ))}
              </ul>
              {!shown.length && <p className="py-6 text-center text-sm text-slate-500">Nothing matches that.</p>}
            </>
          )}
        </CardBody>
      </Card>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <span className="mr-auto text-sm text-slate-500">
          {items.length ? `${formatNumber(items.length)} ${items.length === 1 ? "number" : "numbers"} to write down, for ${formatNumber(chosen.length)} ${chosen.length === 1 ? "product" : "products"}` : data ? "Choose at least one product" : ""}
        </span>
        <Button variant="outline" onClick={() => navigate("/app/inventory/counts")}>
          Cancel
        </Button>
        <Button disabled={!items.length} loading={start.isPending} onClick={() => start.mutate()}>
          Start counting
        </Button>
      </div>
    </div>
  );
}
