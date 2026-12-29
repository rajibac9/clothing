import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { supplierAddressesApi, supplierContactsApi, supplierProductsApi, suppliersApi } from "@/api/services/customers";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProductPicker } from "@/components/patterns/ProductPicker";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";
import type { SupplierAddressInput, SupplierContactInput } from "@/types/customers";

export function SupplierDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [tab, setTab] = useState("details");
  const [lifecycleAction, setLifecycleAction] = useState<"deactivate" | "suspend" | "archive" | null>(null);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [linkProductModalOpen, setLinkProductModalOpen] = useState(false);

  const { data: supplier, isLoading } = useQuery({ queryKey: ["suppliers", id], queryFn: () => suppliersApi.get(id!) });
  const { data: products } = useQuery({
    queryKey: ["supplier-products", id],
    queryFn: () => supplierProductsApi.list({ supplier: id, page_size: 100 }),
    enabled: tab === "products",
  });
  const invalidateProducts = () => void queryClient.invalidateQueries({ queryKey: ["supplier-products", id] });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["suppliers", id] });

  const lifecycle = useMutation({
    mutationFn: (fn: (id: string) => Promise<unknown>) => fn(id!),
    onSuccess: () => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      push({ variant: "success", title: "Supplier updated" });
      setLifecycleAction(null);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update supplier", description: friendlyErrorMessage(err) }),
  });

  const removeContact = useMutation({
    mutationFn: (contactId: number) => supplierContactsApi.remove(contactId),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Contact removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove contact", description: friendlyErrorMessage(err) }),
  });

  const removeAddress = useMutation({
    mutationFn: (addressId: number) => supplierAddressesApi.remove(addressId),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Address removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove address", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !supplier) return <FullPageSpinner />;

  const lifecycleCopy = {
    deactivate: { title: "Deactivate this supplier?", description: "It will no longer appear as an option for new purchase orders." },
    suspend: { title: "Suspend this supplier?", description: "Temporarily blocks this supplier while an issue is investigated." },
    archive: { title: "Archive this supplier?", description: "This is a terminal state and cannot be reversed through the UI." },
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={supplier.name}
        breadcrumbs={[{ label: "Suppliers", to: "/app/suppliers" }, { label: supplier.name }]}
        action={
          <div className="flex items-center gap-2">
            <Badge status={statusVariant(supplier.status)}>{supplier.status}</Badge>
            <Can code={PERMISSIONS.supplier.update}>
              <Button variant="outline" onClick={() => navigate(`/app/suppliers/${supplier.id}/edit`)}>Edit</Button>
            </Can>
            {supplier.status !== "active" && (
              <Can code={PERMISSIONS.supplier.view}>
                <Button onClick={() => lifecycle.mutate(suppliersApi.activate)} loading={lifecycle.isPending}>Activate</Button>
              </Can>
            )}
            {supplier.status === "active" && (
              <>
                <Button variant="outline" onClick={() => setLifecycleAction("deactivate")}>Deactivate</Button>
                <Button variant="outline" onClick={() => setLifecycleAction("suspend")}>Suspend</Button>
              </>
            )}
            {supplier.status !== "archived" && (
              <Button variant="danger" onClick={() => setLifecycleAction("archive")}>Archive</Button>
            )}
          </div>
        }
      />

      <Tabs
        items={[
          { key: "details", label: "Details" },
          { key: "contacts", label: "Contacts", count: supplier.contacts?.length },
          { key: "addresses", label: "Addresses", count: supplier.addresses?.length },
          { key: "products", label: "Products", count: supplier.product_count },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "details" && (
        <Card>
          <CardHeader title="Details" />
          <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Code" value={supplier.code} />
            <Field label="Type" value={supplier.supplier_type} />
            <Field label="Email" value={supplier.email || "-"} />
            <Field label="Phone" value={supplier.phone || "-"} />
            <Field label="Website" value={supplier.website || "-"} />
            <Field label="Payment Terms" value={supplier.payment_terms || "-"} />
            <Field label="Currency" value={supplier.currency || "-"} />
            <Field label="Tax Number" value={supplier.tax_number || "-"} />
            <Field label="Preferred" value={supplier.is_preferred ? "Yes" : "No"} />
            {supplier.notes && <Field label="Notes" value={supplier.notes} />}
          </CardBody>
        </Card>
      )}

      {tab === "contacts" && (
        <Card>
          <CardHeader title="Contacts" action={<Can code={PERMISSIONS.supplierContact.create}><Button size="sm" onClick={() => setContactModalOpen(true)}><Plus className="h-4 w-4" /> Add Contact</Button></Can>} />
          <CardBody>
            {!supplier.contacts?.length ? (
              <p className="py-6 text-center text-sm text-slate-500">No contacts added yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-400">
                  <tr>
                    <th className="py-1.5">Name</th>
                    <th className="py-1.5">Title</th>
                    <th className="py-1.5">Email</th>
                    <th className="py-1.5">Phone</th>
                    <th className="py-1.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {supplier.contacts.map((c) => (
                    <tr key={c.id}>
                      <td className="py-1.5">{c.first_name} {c.last_name} {c.is_primary && <Star className="inline h-3.5 w-3.5 text-warning-500" />}</td>
                      <td className="py-1.5">{c.job_title || "-"}</td>
                      <td className="py-1.5">{c.email || "-"}</td>
                      <td className="py-1.5">{c.phone || c.mobile || "-"}</td>
                      <td className="py-1.5 text-right">
                        <Can code={PERMISSIONS.supplierContact.delete}>
                          <button type="button" onClick={() => removeContact.mutate(c.id)} className="text-slate-400 hover:text-danger-600"><Trash2 className="h-4 w-4" /></button>
                        </Can>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardBody>
        </Card>
      )}

      {tab === "addresses" && (
        <Card>
          <CardHeader title="Addresses" action={<Can code={PERMISSIONS.supplierAddress.create}><Button size="sm" onClick={() => setAddressModalOpen(true)}><Plus className="h-4 w-4" /> Add Address</Button></Can>} />
          <CardBody>
            {!supplier.addresses?.length ? (
              <p className="py-6 text-center text-sm text-slate-500">No addresses added yet.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {supplier.addresses.map((a) => (
                  <div key={a.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                    <div className="flex items-start justify-between">
                      <p className="font-medium text-slate-900">{a.label || a.address_type} {a.is_primary && <Star className="inline h-3.5 w-3.5 text-warning-500" />}</p>
                      <Can code={PERMISSIONS.supplierAddress.delete}>
                        <button type="button" onClick={() => removeAddress.mutate(a.id)} className="text-slate-400 hover:text-danger-600"><Trash2 className="h-4 w-4" /></button>
                      </Can>
                    </div>
                    <p className="text-slate-600">{[a.address_line_1, a.address_line_2, a.city, a.state_province, a.postal_code, a.country].filter(Boolean).join(", ") || "-"}</p>
                    {a.phone && <p className="mt-1 text-slate-500">{a.phone}</p>}
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {tab === "products" && (
        <Card>
          <CardHeader
            title="Products Supplied"
            action={
              <Can code={PERMISSIONS.supplierProduct.create}>
                <Button size="sm" onClick={() => setLinkProductModalOpen(true)}>
                  <Plus className="h-4 w-4" /> Link Product
                </Button>
              </Can>
            }
          />
          <CardBody>
            {!products?.results.length ? (
              <p className="py-6 text-center text-sm text-slate-500">No products linked to this supplier yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-400">
                  <tr>
                    <th className="py-1.5">Supplier SKU</th>
                    <th className="py-1.5">Cost</th>
                    <th className="py-1.5">MOQ</th>
                    <th className="py-1.5">Lead Time</th>
                    <th className="py-1.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.results.map((p) => (
                    <tr key={p.id}>
                      <td className="py-1.5">{p.supplier_sku || "-"}</td>
                      <td className="py-1.5">{p.unit_cost ? formatMoney(p.unit_cost, p.currency) : "-"}</td>
                      <td className="py-1.5">{p.minimum_order_quantity ?? "-"}</td>
                      <td className="py-1.5">{p.lead_time_days !== null ? `${p.lead_time_days}d` : "-"}</td>
                      <td className="py-1.5"><Badge status={p.is_active ? "success" : "neutral"}>{p.is_active ? "Active" : "Inactive"}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardBody>
        </Card>
      )}

      <ConfirmDialog
        open={!!lifecycleAction}
        title={lifecycleAction ? lifecycleCopy[lifecycleAction].title : ""}
        description={lifecycleAction ? lifecycleCopy[lifecycleAction].description : ""}
        loading={lifecycle.isPending}
        onCancel={() => setLifecycleAction(null)}
        onConfirm={() => {
          if (lifecycleAction === "deactivate") lifecycle.mutate(suppliersApi.deactivate);
          if (lifecycleAction === "suspend") lifecycle.mutate(suppliersApi.suspend);
          if (lifecycleAction === "archive") lifecycle.mutate(suppliersApi.archive);
        }}
      />

      {contactModalOpen && <AddContactModal supplierId={supplier.id} onClose={() => setContactModalOpen(false)} onAdded={() => { invalidate(); setContactModalOpen(false); }} />}
      {addressModalOpen && <AddAddressModal supplierId={supplier.id} onClose={() => setAddressModalOpen(false)} onAdded={() => { invalidate(); setAddressModalOpen(false); }} />}
      {linkProductModalOpen && (
        <LinkProductModal
          supplierId={supplier.id}
          onClose={() => setLinkProductModalOpen(false)}
          onAdded={() => {
            invalidateProducts();
            void queryClient.invalidateQueries({ queryKey: ["suppliers", id] });
            setLinkProductModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function LinkProductModal({ supplierId, onClose, onAdded }: { supplierId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [product, setProduct] = useState<{ id: string; name: string } | null>(null);
  const [supplierSku, setSupplierSku] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [moq, setMoq] = useState("");
  const [leadTime, setLeadTime] = useState("");

  const mutation = useMutation({
    mutationFn: () =>
      supplierProductsApi.create({
        supplier_id: supplierId,
        product_id: product!.id,
        supplier_sku: supplierSku,
        unit_cost: unitCost || null,
        minimum_order_quantity: moq || null,
        lead_time_days: leadTime ? Number(leadTime) : null,
      }),
    onSuccess: () => {
      onAdded();
      push({ variant: "success", title: "Product linked" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't link product", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Link Product to Supplier"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!product} loading={mutation.isPending} onClick={() => mutation.mutate()}>Link Product</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ProductPicker value={product} onChange={setProduct} />
        <div className="grid grid-cols-2 gap-4">
          <Input label="Supplier SKU" value={supplierSku} onChange={(e) => setSupplierSku(e.target.value)} />
          <Input label="Unit Cost" type="number" step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
          <Input label="Min. Order Qty" type="number" step="0.01" value={moq} onChange={(e) => setMoq(e.target.value)} />
          <Input label="Lead Time (days)" type="number" value={leadTime} onChange={(e) => setLeadTime(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}

function AddContactModal({ supplierId, onClose, onAdded }: { supplierId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<SupplierContactInput & { first_name: string }>({ first_name: "", last_name: "", job_title: "", email: "", phone: "", is_primary: false });

  const mutation = useMutation({
    mutationFn: () => suppliersApi.addContact(supplierId, form),
    onSuccess: () => {
      onAdded();
      push({ variant: "success", title: "Contact added" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add contact", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal open onClose={onClose} title="Add Contact" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.first_name} loading={mutation.isPending} onClick={() => mutation.mutate()}>Add</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="First Name" required value={form.first_name} onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))} />
        <Input label="Last Name" value={form.last_name} onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))} />
        <Input label="Job Title" value={form.job_title} onChange={(e) => setForm((f) => ({ ...f, job_title: e.target.value }))} />
        <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
        <Input label="Phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
          <input type="checkbox" checked={form.is_primary} onChange={(e) => setForm((f) => ({ ...f, is_primary: e.target.checked }))} /> Primary contact
        </label>
      </div>
    </Modal>
  );
}

function AddAddressModal({ supplierId, onClose, onAdded }: { supplierId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<SupplierAddressInput>({ address_type: "billing", label: "", address_line_1: "", city: "", country: "", is_primary: false });

  const mutation = useMutation({
    mutationFn: () => suppliersApi.addAddress(supplierId, form),
    onSuccess: () => {
      onAdded();
      push({ variant: "success", title: "Address added" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add address", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal open onClose={onClose} title="Add Address" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={mutation.isPending} onClick={() => mutation.mutate()}>Add</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select label="Type" options={[{ value: "billing", label: "Billing" }, { value: "shipping", label: "Shipping" }, { value: "other", label: "Other" }]} value={form.address_type} onChange={(e) => setForm((f) => ({ ...f, address_type: e.target.value }))} />
        <Input label="Label" value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} />
        <div className="sm:col-span-2"><Input label="Address Line 1" value={form.address_line_1} onChange={(e) => setForm((f) => ({ ...f, address_line_1: e.target.value }))} /></div>
        <Input label="City" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
        <Input label="Country" placeholder="2-letter code" maxLength={2} value={form.country} onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))} />
      </div>
    </Modal>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-sm text-slate-800">{value}</p>
    </div>
  );
}
