import { useQuery } from "@tanstack/react-query";
import { Package, Search, Truck, User, Users, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";

import { customersApi, suppliersApi } from "@/api/services/customers";
import { productsApi } from "@/api/services/products";
import { purchasingApi } from "@/api/services/purchasing";
import { salesApi } from "@/api/services/sales";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useCan } from "@/permissions/useCan";
import { PERMISSIONS } from "@/constants/permissions";

/**
 * Global search (spec section 14): there is no single backend search
 * endpoint, so this fans out to the SAME list endpoints/search_fields
 * each module's own list page already uses (Development Rule: reuse,
 * never duplicate a backend capability) -- a handful of small, parallel,
 * permission-gated `?search=` calls, not a new aggregation endpoint.
 * Every result still only shows what that resource's own list endpoint
 * would return to this user (tenant isolation + RBAC enforced
 * server-side exactly as it is for the module's own page).
 */
export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 300);
  const navigate = useNavigate();
  const { can } = useCan();

  const enabled = debounced.length >= 2;

  const products = useQuery({
    queryKey: ["global-search", "products", debounced],
    queryFn: () => productsApi.list({ search: debounced, page_size: 5 }),
    enabled: enabled && can(PERMISSIONS.product.view),
  });
  const customers = useQuery({
    queryKey: ["global-search", "customers", debounced],
    queryFn: () => customersApi.list({ search: debounced, page_size: 5 }),
    enabled: enabled && can(PERMISSIONS.customer.view),
  });
  const suppliers = useQuery({
    queryKey: ["global-search", "suppliers", debounced],
    queryFn: () => suppliersApi.list({ search: debounced, page_size: 5 }),
    enabled: enabled && can(PERMISSIONS.supplier.view),
  });
  const orders = useQuery({
    queryKey: ["global-search", "orders", debounced],
    queryFn: () => salesApi.list({ search: debounced, page_size: 5 }),
    enabled: enabled && can(PERMISSIONS.order.view),
  });
  const purchaseOrders = useQuery({
    queryKey: ["global-search", "purchase-orders", debounced],
    queryFn: () => purchasingApi.list({ search: debounced, page_size: 5 }),
    enabled: enabled && can(PERMISSIONS.purchaseOrder.view),
  });

  const goTo = (path: string) => {
    setOpen(false);
    setQuery("");
    navigate(path);
  };

  const hasResults =
    (products.data?.results.length ?? 0) +
      (customers.data?.results.length ?? 0) +
      (suppliers.data?.results.length ?? 0) +
      (orders.data?.results.length ?? 0) +
      (purchaseOrders.data?.results.length ?? 0) >
    0;

  return (
    <div className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        placeholder="Search products, customers, invoices..."
        className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-8 text-sm placeholder:text-slate-400 focus-visible:border-brand-500 focus-visible:bg-white"
      />
      {query && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => setQuery("")}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
        >
          <X className="h-4 w-4" />
        </button>
      )}

      {open && enabled && (
        <div className="absolute left-0 top-full z-30 mt-2 w-full rounded-lg border border-slate-200 bg-white py-2 shadow-lg">
          {!hasResults ? (
            <p className="px-3 py-4 text-center text-sm text-slate-400">No matches found.</p>
          ) : (
            <>
              {!!products.data?.results.length && (
                <SearchGroup icon={Package} label="Products">
                  {products.data.results.map((p) => (
                    <SearchResult key={p.id} title={p.name} subtitle={p.sku} onClick={() => goTo(`/app/products/${p.id}`)} />
                  ))}
                </SearchGroup>
              )}
              {!!customers.data?.results.length && (
                <SearchGroup icon={User} label="Customers">
                  {customers.data.results.map((c) => (
                    <SearchResult key={c.id} title={c.display_name} subtitle={c.email} onClick={() => goTo(`/app/customers/${c.id}`)} />
                  ))}
                </SearchGroup>
              )}
              {!!suppliers.data?.results.length && (
                <SearchGroup icon={Users} label="Suppliers">
                  {suppliers.data.results.map((s) => (
                    <SearchResult key={s.id} title={s.name} subtitle={s.code} onClick={() => goTo(`/app/suppliers/${s.id}`)} />
                  ))}
                </SearchGroup>
              )}
              {!!orders.data?.results.length && (
                <SearchGroup icon={Search} label="Sales Orders">
                  {orders.data.results.map((o) => (
                    <SearchResult
                      key={o.id}
                      title={o.order_number}
                      subtitle={o.customer_name_snapshot}
                      onClick={() => goTo(`/app/sales/${o.id}`)}
                    />
                  ))}
                </SearchGroup>
              )}
              {!!purchaseOrders.data?.results.length && (
                <SearchGroup icon={Truck} label="Purchase Orders">
                  {purchaseOrders.data.results.map((o) => (
                    <SearchResult
                      key={o.id}
                      title={o.po_number}
                      subtitle={o.supplier_name}
                      onClick={() => goTo(`/app/purchases/${o.id}`)}
                    />
                  ))}
                </SearchGroup>
              )}
            </>
          )}
        </div>
      )}

      {open && <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} aria-hidden />}
    </div>
  );
}

function SearchGroup({ icon: Icon, label, children }: { icon: typeof Search; label: string; children: ReactNode }) {
  return (
    <div className="relative z-30">
      <div className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      {children}
    </div>
  );
}

function SearchResult({ title, subtitle, onClick }: { title: string; subtitle?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full flex-col items-start px-3 py-1.5 text-left hover:bg-slate-50"
    >
      <span className="text-sm text-slate-900">{title}</span>
      {subtitle && <span className="text-xs text-slate-400">{subtitle}</span>}
    </button>
  );
}
