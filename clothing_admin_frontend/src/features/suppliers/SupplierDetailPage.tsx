import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Package, Pencil, Plus, Users } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { supplierAddressesApi, supplierContactsApi, supplierProductsApi, suppliersApi } from "@/api/services/customers";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { AddressesPanel } from "@/components/patterns/AddressesPanel";
import { Panel } from "@/components/patterns/Panel";
import { PieceName } from "@/components/patterns/PieceName";
import { ProductPicker } from "@/components/patterns/ProductPicker";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Fact } from "@/components/ui/Fact";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import type { SupplierContactInput } from "@/types/customers";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney, formatNumber } from "@/utils/format";
import { statusLabel } from "@/utils/statusVariant";
import { stillUsed } from "@/utils/stillUsed";

const STOPS = {
  deactivate: { title: "Stop buying from them?", description: "They no longer come up when you write a purchase. You can bring them back any time.", run: suppliersApi.deactivate },
  suspend: { title: "Put them on hold?", description: "Nobody can buy from them until you make them active again.", run: suppliersApi.suspend },
  archive: { title: "Archive this supplier?", description: "They leave your list for good. Old purchases stay.", run: suppliersApi.archive },
};

export function SupplierDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const [tab, setTab] = useUrlState("tab", "products", "list");
  const [stop, setStop] = useState<keyof typeof STOPS | null>(null);
  const [adding, setAdding] = useState<"contact" | "product" | null>(null);

  const { data: supplier, isLoading } = useQuery({ queryKey: ["suppliers", id], queryFn: () => suppliersApi.get(id!) });
  const { data: products } = useQuery({ queryKey: ["supplier-products", id], queryFn: () => supplierProductsApi.list({ supplier: id, page_size: 100 }), enabled: tab === "products" });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["suppliers"] });
    void queryClient.invalidateQueries({ queryKey: ["supplier-products", id] });
  };

  const change = useMutation({
    mutationFn: (run: (id: string) => Promise<unknown>) => run(id!),
    onSuccess: () => {
      refresh();
      push({ variant: "success", title: "Supplier updated" });
      setStop(null);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't change the supplier", description: friendlyErrorMessage(err) }),
  });

  const removeContact = useMutation({
    mutationFn: (contactId: number) => supplierContactsApi.remove(contactId),
    onSuccess: () => {
      refresh();
      push({ variant: "success", title: "Person removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove them", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !supplier) return <FullPageSpinner />;

  const contacts = stillUsed(supplier.contacts);
  const active = supplier.status === "active";
  const mayChange = can(PERMISSIONS.supplier.update);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={supplier.name}
        breadcrumbs={[{ label: "Suppliers", to: "/app/suppliers" }, { label: supplier.name }]}
        description={
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <StatusBadge value={supplier.status} />
            {supplier.is_preferred && <Badge status="info">First choice</Badge>}
            {supplier.phone && (
              <a href={`tel:${supplier.phone}`} className="hover:text-slate-900 hover:underline">
                {supplier.phone}
              </a>
            )}
            {supplier.email && (
              <a href={`mailto:${supplier.email}`} className="hover:text-slate-900 hover:underline">
                {supplier.email}
              </a>
            )}
          </span>
        }
        action={
          <>
            {mayChange && (
              <Button variant="outline" onClick={() => navigate(`/app/suppliers/${supplier.id}/edit`)}>
                <Pencil className="h-4 w-4" /> Edit
              </Button>
            )}
            {mayChange && !active && (
              <Button loading={change.isPending} onClick={() => change.mutate(suppliersApi.activate)}>
                Make active again
              </Button>
            )}
            <MoreMenu
              actions={[
                mayChange && active && { label: "Stop buying from them", onClick: () => setStop("deactivate") },
                mayChange && active && { label: "Put on hold", onClick: () => setStop("suspend") },
                mayChange && supplier.status !== "archived" && { label: "Archive", danger: true, onClick: () => setStop("archive") },
              ]}
            />
          </>
        }
      />

      <Tabs
        items={[
          { key: "products", label: "What they sell you", count: supplier.product_count },
          { key: "contacts", label: "People", count: contacts.length },
          { key: "addresses", label: "Addresses", count: stillUsed(supplier.addresses).length },
          { key: "details", label: "Details" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "products" && (
        <Panel
          title="What they sell you"
          description="A purchase from them starts with these prices."
          icon={Package}
          rows={products?.results}
          empty={{ title: "No products from them yet", description: "Add what they sell and their price, and a purchase fills itself in." }}
          action={
            <Can code={PERMISSIONS.supplierProduct.create}>
              <Button size="sm" variant="outline" onClick={() => setAdding("product")}>
                <Plus className="h-4 w-4" /> Add product
              </Button>
            </Can>
          }
        >
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="What they sell you">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
                <tr>
                  <th className="py-2.5 pr-4">Product</th>
                  <th className="py-2.5 pr-4 text-right">Least you can buy</th>
                  <th className="py-2.5 pr-4 text-right">Arrives in</th>
                  <th className="py-2.5 text-right">Their price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(products?.results ?? []).map((p) => (
                  <tr key={p.id} className={p.is_active ? undefined : "opacity-60"}>
                    <td className="min-w-56 py-2.5 pr-4">
                      <PieceName name={p.product_name} options={p.options || (p.is_active ? "" : "Not used now")} sku={p.supplier_sku && `Their code ${p.supplier_sku}`} image={p.image_url} />
                    </td>
                    <td className="py-2.5 pr-4 text-right whitespace-nowrap">{p.minimum_order_quantity ? `${formatNumber(p.minimum_order_quantity)} pieces` : "-"}</td>
                    <td className="py-2.5 pr-4 text-right whitespace-nowrap">{p.lead_time_days === null ? "-" : `${p.lead_time_days} ${p.lead_time_days === 1 ? "day" : "days"}`}</td>
                    <td className="py-2.5 text-right font-medium whitespace-nowrap text-slate-900">{p.unit_cost ? formatMoney(p.unit_cost, p.effective_currency || p.currency || undefined) : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === "contacts" && (
        <Panel
          title="People to talk to"
          icon={Users}
          rows={contacts}
          empty={{ title: "Nobody added yet", description: "Who do you call when a delivery is late?" }}
          action={
            <Can code={PERMISSIONS.supplierContact.create}>
              <Button size="sm" variant="outline" onClick={() => setAdding("contact")}>
                <Plus className="h-4 w-4" /> Add person
              </Button>
            </Can>
          }
        >
          <ul className="divide-y divide-slate-100">
            {contacts.map((c) => {
              const name = `${c.first_name} ${c.last_name}`.trim();
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-3 text-sm">
                  <div className="min-w-44 flex-1">
                    <p className="flex items-center gap-2 font-medium text-slate-900">
                      {name}
                      {c.is_primary && <Badge status="info">First to call</Badge>}
                    </p>
                    {c.job_title && <p className="text-[13px] text-slate-500">{c.job_title}</p>}
                  </div>
                  {(c.mobile || c.phone) && (
                    <a href={`tel:${c.mobile || c.phone}`} className="text-slate-600 hover:text-slate-900 hover:underline">
                      {c.mobile || c.phone}
                    </a>
                  )}
                  {c.email && (
                    <a href={`mailto:${c.email}`} className="text-slate-600 hover:text-slate-900 hover:underline">
                      {c.email}
                    </a>
                  )}
                  <Can code={PERMISSIONS.supplierContact.delete}>
                    <RemoveButton what={name} onRemove={() => removeContact.mutate(c.id)} />
                  </Can>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      {tab === "addresses" && (
        <AddressesPanel
          addresses={supplier.addresses ?? []}
          types={[
            { value: "billing", label: "Office and bills" },
            { value: "shipping", label: "Where goods come from" },
            { value: "other", label: "Something else" },
          ]}
          permissions={PERMISSIONS.supplierAddress}
          add={(form) => suppliersApi.addAddress(supplier.id, form)}
          remove={supplierAddressesApi.remove}
          onChanged={refresh}
        />
      )}

      {tab === "details" && (
        <Card>
          <CardBody className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
            <Fact label="Phone" value={supplier.phone} />
            <Fact label="Email" value={supplier.email} />
            <Fact label="Website" value={supplier.website} />
            <Fact label="Kind" value={statusLabel(supplier.supplier_type)} />
            <Fact label="When you pay" value={supplier.payment_terms} />
            <Fact label="Currency" value={supplier.currency} />
            <Fact label="PAN or VAT number" value={supplier.tax_number} />
            <Fact label="Code" value={supplier.code} />
            {supplier.notes && (
              <div className="col-span-full max-w-[65ch] border-t border-slate-100 pt-5">
                <Fact label="Notes" value={supplier.notes} />
              </div>
            )}
          </CardBody>
        </Card>
      )}

      <ConfirmDialog open={!!stop} title={stop ? STOPS[stop].title : ""} description={stop ? STOPS[stop].description : ""} loading={change.isPending} onCancel={() => setStop(null)} onConfirm={() => stop && change.mutate(STOPS[stop].run)} />
      {adding === "contact" && <ContactModal supplierId={supplier.id} first={!contacts.length} onClose={() => setAdding(null)} onAdded={() => { refresh(); setAdding(null); }} />}
      {adding === "product" && <ProductModal supplierId={supplier.id} onClose={() => setAdding(null)} onAdded={() => { refresh(); setAdding(null); }} />}
    </div>
  );
}

function ProductModal({ supplierId, onClose, onAdded }: { supplierId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [product, setProduct] = useState<{ id: string; name: string } | null>(null);
  const [form, setForm] = useState({ code: "", cost: "", least: "", days: "" });
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));

  const saving = useMutation({
    mutationFn: () =>
      supplierProductsApi.create({
        supplier_id: supplierId,
        product_id: product!.id,
        supplier_sku: form.code,
        unit_cost: form.cost || null,
        minimum_order_quantity: form.least || null,
        lead_time_days: form.days ? Number(form.days) : null,
      }),
    onSuccess: () => {
      onAdded();
      push({ variant: "success", title: "Product added" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add the product", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Add a product they sell you"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!product} loading={saving.isPending} onClick={() => saving.mutate()}>
            Add product
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ProductPicker value={product} onChange={setProduct} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Their price for one" type="number" min="0" step="0.01" value={form.cost} onChange={(e) => set({ cost: e.target.value })} />
          <Input label="Their code for it" value={form.code} onChange={(e) => set({ code: e.target.value })} />
          <Input label="Least you can buy" type="number" min="1" step="1" hint="In pieces" value={form.least} onChange={(e) => set({ least: e.target.value })} />
          <Input label="Arrives in" type="number" min="0" step="1" hint="In days" value={form.days} onChange={(e) => set({ days: e.target.value })} />
        </div>
      </div>
    </Modal>
  );
}

function ContactModal({ supplierId, first, onClose, onAdded }: { supplierId: string; first: boolean; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<SupplierContactInput & { first_name: string }>({ first_name: "", last_name: "", job_title: "", email: "", phone: "", is_primary: first });
  const set = (change: Partial<typeof form>) => setForm((f) => ({ ...f, ...change }));

  const saving = useMutation({
    mutationFn: () => suppliersApi.addContact(supplierId, form),
    onSuccess: () => {
      onAdded();
      push({ variant: "success", title: "Person added" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add them", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Add a person"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!form.first_name.trim()} loading={saving.isPending} onClick={() => saving.mutate()}>
            Add person
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="First name" required value={form.first_name} onChange={(e) => set({ first_name: e.target.value })} />
        <Input label="Last name" value={form.last_name} onChange={(e) => set({ last_name: e.target.value })} />
        <Input label="Phone" value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
        <Input label="Email" type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
        <Input label="What they do" placeholder="Sales, accounts" value={form.job_title} onChange={(e) => set({ job_title: e.target.value })} />
        <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
          <input type="checkbox" checked={form.is_primary} onChange={(e) => set({ is_primary: e.target.checked })} /> Call this person first
        </label>
      </div>
    </Modal>
  );
}
