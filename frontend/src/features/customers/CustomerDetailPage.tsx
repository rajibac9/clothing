import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { customerAddressesApi, customersApi } from "@/api/services/customers";
import { loyaltyApi } from "@/api/services/loyalty";
import { salesApi } from "@/api/services/sales";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney, formatNumber } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";
import type { CustomerAddressInput } from "@/types/customers";

export function CustomerDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [tab, setTab] = useState("details");
  const [lifecycleAction, setLifecycleAction] = useState<"deactivate" | "suspend" | "archive" | null>(null);
  const [addressModalOpen, setAddressModalOpen] = useState(false);

  const { data: customer, isLoading } = useQuery({ queryKey: ["customers", id], queryFn: () => customersApi.get(id!) });
  const { data: addresses } = useQuery({ queryKey: ["customer-addresses", id], queryFn: () => customersApi.addresses(id!, { page_size: 100 }), enabled: tab === "addresses" });
  const { data: orders } = useQuery({ queryKey: ["customer-orders", id], queryFn: () => salesApi.list({ customer: id, page_size: 20 }), enabled: tab === "orders" });
  const { data: loyaltySummary } = useQuery({ queryKey: ["customer-loyalty", id], queryFn: () => loyaltyApi.customerSummary(id!), enabled: tab === "loyalty" });

  const invalidateAddresses = () => void queryClient.invalidateQueries({ queryKey: ["customer-addresses", id] });

  const lifecycle = useMutation({
    mutationFn: (fn: (id: string) => Promise<unknown>) => fn(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["customers", id] });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      push({ variant: "success", title: "Customer updated" });
      setLifecycleAction(null);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update customer", description: friendlyErrorMessage(err) }),
  });

  const removeAddress = useMutation({
    mutationFn: (addressId: number) => customerAddressesApi.remove(addressId),
    onSuccess: () => {
      invalidateAddresses();
      push({ variant: "success", title: "Address removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove address", description: friendlyErrorMessage(err) }),
  });

  const enroll = useMutation({
    mutationFn: () => loyaltyApi.enrollCustomer(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["customer-loyalty", id] });
      push({ variant: "success", title: "Customer enrolled in loyalty program" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't enroll customer", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !customer) return <FullPageSpinner />;

  const lifecycleCopy = {
    deactivate: { title: "Deactivate this customer?", description: "They will remain in your records but flagged inactive." },
    suspend: { title: "Suspend this customer?", description: "Temporarily blocks this customer while an issue is investigated." },
    archive: { title: "Archive this customer?", description: "This is a terminal state and cannot be reversed through the UI." },
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={customer.display_name}
        breadcrumbs={[{ label: "Customers", to: "/app/customers" }, { label: customer.display_name }]}
        action={
          <div className="flex items-center gap-2">
            <Badge status={statusVariant(customer.status)}>{customer.status}</Badge>
            <Can code={PERMISSIONS.customer.update}>
              <Button variant="outline" onClick={() => navigate(`/app/customers/${customer.id}/edit`)}>Edit</Button>
            </Can>
            {customer.status !== "active" && (
              <Can code={PERMISSIONS.customer.activate}>
                <Button loading={lifecycle.isPending} onClick={() => lifecycle.mutate(customersApi.activate)}>Activate</Button>
              </Can>
            )}
            {customer.status === "active" && (
              <>
                <Can code={PERMISSIONS.customer.update}>
                  <Button variant="outline" onClick={() => setLifecycleAction("deactivate")}>Deactivate</Button>
                </Can>
                <Can code={PERMISSIONS.customer.suspend}>
                  <Button variant="outline" onClick={() => setLifecycleAction("suspend")}>Suspend</Button>
                </Can>
              </>
            )}
            {customer.status !== "archived" && (
              <Can code={PERMISSIONS.customer.archive}>
                <Button variant="danger" onClick={() => setLifecycleAction("archive")}>Archive</Button>
              </Can>
            )}
          </div>
        }
      />

      <Tabs items={[{ key: "details", label: "Details" }, { key: "addresses", label: "Addresses" }, { key: "orders", label: "Orders" }, { key: "loyalty", label: "Loyalty" }]} active={tab} onChange={setTab} />

      {tab === "details" && (
        <Card>
          <CardHeader title="Contact" />
          <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Customer #" value={customer.customer_number} />
            <Field label="Email" value={customer.email || "-"} />
            <Field label="Phone" value={customer.phone || customer.mobile_phone || "-"} />
            <Field label="Type" value={customer.customer_type} />
            <Field label="Group" value={customer.customer_group_name ?? "-"} />
            <Field label="Preferred Contact" value={customer.preferred_contact_method ?? "-"} />
            {customer.tax_number !== undefined && <Field label="Tax Number" value={customer.tax_number || "-"} />}
            {customer.date_of_birth !== undefined && <Field label="Date of Birth" value={customer.date_of_birth ? formatDate(customer.date_of_birth) : "-"} />}
            {customer.notes !== undefined && customer.notes && <Field label="Notes" value={customer.notes} />}
          </CardBody>
        </Card>
      )}

      {tab === "addresses" && (
        <Card>
          <CardHeader title="Addresses" action={<Can code={PERMISSIONS.customerAddress.create}><Button size="sm" onClick={() => setAddressModalOpen(true)}><Plus className="h-4 w-4" /> Add Address</Button></Can>} />
          <CardBody>
            {!addresses?.results.length ? (
              <p className="py-6 text-center text-sm text-slate-500">No addresses added yet.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {addresses.results.map((a) => (
                  <div key={a.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                    <div className="flex items-start justify-between">
                      <p className="font-medium text-slate-900">{a.label || a.address_type} {a.is_primary && <Star className="inline h-3.5 w-3.5 text-warning-500" />}</p>
                      <Can code={PERMISSIONS.customerAddress.delete}>
                        <button type="button" onClick={() => removeAddress.mutate(a.id)} className="text-slate-400 hover:text-danger-600"><Trash2 className="h-4 w-4" /></button>
                      </Can>
                    </div>
                    <p className="text-slate-600">{[a.recipient_name, a.address_line_1, a.address_line_2, a.city, a.state_province, a.postal_code, a.country].filter(Boolean).join(", ") || "-"}</p>
                    {a.phone && <p className="mt-1 text-slate-500">{a.phone}</p>}
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {tab === "orders" && (
        <Card>
          <CardHeader title="Order History" />
          <CardBody>
            {!orders?.results.length ? (
              <p className="py-6 text-center text-sm text-slate-500">No orders placed yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-400">
                  <tr>
                    <th className="py-1.5">Order #</th>
                    <th className="py-1.5">Total</th>
                    <th className="py-1.5">Status</th>
                    <th className="py-1.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.results.map((o) => (
                    <tr key={o.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/app/sales/${o.id}`)}>
                      <td className="py-1.5 font-medium text-slate-900">{o.order_number}</td>
                      <td className="py-1.5">{formatMoney(o.total_amount, o.currency)}</td>
                      <td className="py-1.5"><Badge status={statusVariant(o.status)}>{o.status.replace(/_/g, " ")}</Badge></td>
                      <td className="py-1.5">{formatDate(o.order_date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardBody>
        </Card>
      )}

      {tab === "loyalty" && (
        <Card>
          <CardHeader title="Loyalty" />
          <CardBody>
            {!loyaltySummary ? (
              <p className="py-6 text-center text-sm text-slate-500">Loading...</p>
            ) : !loyaltySummary.enrolled ? (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <p className="text-sm text-slate-500">{loyaltySummary.reason ?? "Not enrolled in the loyalty program yet."}</p>
                {loyaltySummary.program_name && (
                  <Can code={PERMISSIONS.loyaltyAccount.create}>
                    <Button loading={enroll.isPending} onClick={() => enroll.mutate()}>Enroll in {loyaltySummary.program_name}</Button>
                  </Can>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Field label="Program" value={loyaltySummary.program_name} />
                <Field label="Tier" value={loyaltySummary.current_tier_name ?? "-"} />
                <Field label="Points Balance" value={formatNumber(loyaltySummary.points_balance)} />
                <Field label="Lifetime Earned" value={formatNumber(loyaltySummary.lifetime_points_earned)} />
              </div>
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
          if (lifecycleAction === "deactivate") lifecycle.mutate(customersApi.deactivate);
          if (lifecycleAction === "suspend") lifecycle.mutate(customersApi.suspend);
          if (lifecycleAction === "archive") lifecycle.mutate(customersApi.archive);
        }}
      />

      {addressModalOpen && <AddAddressModal customerId={customer.id} onClose={() => setAddressModalOpen(false)} onAdded={() => { invalidateAddresses(); setAddressModalOpen(false); }} />}
    </div>
  );
}

function AddAddressModal({ customerId, onClose, onAdded }: { customerId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<CustomerAddressInput>({ address_type: "shipping", label: "", recipient_name: "", address_line_1: "", city: "", country: "", is_primary: false });

  const mutation = useMutation({
    mutationFn: () => customersApi.addAddress(customerId, form),
    onSuccess: () => {
      onAdded();
      push({ variant: "success", title: "Address added" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add address", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal open onClose={onClose} title="Add Address" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={mutation.isPending} onClick={() => mutation.mutate()}>Add</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select label="Type" options={[{ value: "shipping", label: "Shipping" }, { value: "billing", label: "Billing" }, { value: "other", label: "Other" }]} value={form.address_type} onChange={(e) => setForm((f) => ({ ...f, address_type: e.target.value }))} />
        <Input label="Recipient Name" value={form.recipient_name} onChange={(e) => setForm((f) => ({ ...f, recipient_name: e.target.value }))} />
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
