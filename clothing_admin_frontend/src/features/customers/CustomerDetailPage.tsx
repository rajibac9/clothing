import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { customerAddressesApi, customersApi } from "@/api/services/customers";
import { loyaltyApi } from "@/api/services/loyalty";
import { salesApi } from "@/api/services/sales";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Fact } from "@/components/ui/Fact";
import { Figure, Figures } from "@/components/ui/Figures";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Tabs } from "@/components/ui/Tabs";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { AddressesPanel } from "@/components/patterns/AddressesPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney, formatNumber } from "@/utils/format";
import { statusLabel } from "@/utils/statusVariant";

export function CustomerDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const [tab, setTab] = useUrlState("tab", "orders", "list");
  const [lifecycleAction, setLifecycleAction] = useState<"deactivate" | "suspend" | "archive" | null>(null);

  const { data: customer, isLoading } = useQuery({ queryKey: ["customers", id], queryFn: () => customersApi.get(id!) });
  const { data: addresses } = useQuery({ queryKey: ["customer-addresses", id], queryFn: () => customersApi.addresses(id!, { page_size: 100 }), enabled: tab === "addresses" });
  const { data: orders } = useQuery({ queryKey: ["customer-orders", id], queryFn: () => salesApi.list({ customer: id, page_size: 20 }), enabled: can(PERMISSIONS.order.view) });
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

  const enroll = useMutation({
    mutationFn: () => loyaltyApi.enrollCustomer(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["customer-loyalty", id] });
      push({ variant: "success", title: "Customer enrolled in loyalty program" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't enroll customer", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !customer) return <FullPageSpinner />;

  const phone = customer.mobile_phone || customer.phone;
  const kept = (orders?.results ?? []).filter((o) => o.status !== "cancelled" && o.status !== "draft");
  const cameBack = (orders?.results ?? []).filter((o) => o.status === "cancelled").length;
  const spent = kept.reduce((sum, o) => sum + Number(o.total_amount ?? 0), 0);
  const allLoaded = !orders || orders.count <= orders.results.length;

  const lifecycleCopy = {
    deactivate: { title: "Mark them as inactive?", description: "They stay in your list, and you can bring them back any time." },
    suspend: { title: "Stop their orders?", description: "Nobody can write a new order for them until you make them active again." },
    archive: { title: "Archive this customer?", description: "They leave your list for good. Their old orders stay." },
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={customer.display_name}
        breadcrumbs={[{ label: "Customers", to: "/app/customers" }, { label: customer.display_name }]}
        description={
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <StatusBadge value={customer.status} />
            {phone && (
              <a href={`tel:${phone}`} className="hover:text-slate-900 hover:underline">
                {phone}
              </a>
            )}
            {customer.email && (
              <a href={`mailto:${customer.email}`} className="hover:text-slate-900 hover:underline">
                {customer.email}
              </a>
            )}
          </span>
        }
        action={
          <>
            <Can code={PERMISSIONS.customer.update}>
              <Button variant="outline" onClick={() => navigate(`/app/customers/${customer.id}/edit`)}>
                <Pencil className="h-4 w-4" /> Edit
              </Button>
            </Can>
            {customer.status !== "active" && (
              <Can code={PERMISSIONS.customer.activate}>
                <Button loading={lifecycle.isPending} onClick={() => lifecycle.mutate(customersApi.activate)}>
                  Make active again
                </Button>
              </Can>
            )}
            <MoreMenu
              actions={[
                customer.status === "active" && can(PERMISSIONS.customer.update) && { label: "Mark as inactive", onClick: () => setLifecycleAction("deactivate") },
                customer.status === "active" && can(PERMISSIONS.customer.suspend) && { label: "Stop their orders", onClick: () => setLifecycleAction("suspend") },
                customer.status !== "archived" && can(PERMISSIONS.customer.archive) && { label: "Archive", danger: true, onClick: () => setLifecycleAction("archive") },
              ]}
            />
          </>
        }
      />

      {can(PERMISSIONS.order.view) && (
        <Figures className="lg:grid-cols-4">
          <Figure label="Orders" value={orders ? formatNumber(orders.count) : "-"} note={orders && (cameBack ? `${cameBack} cancelled` : orders.count ? "none cancelled" : "not yet")} />
          <Figure label={allLoaded ? "Bought for" : "Last 20 orders"} value={orders ? formatMoney(spent) : "-"} note={orders && kept.length > 0 && `${formatMoney(spent / kept.length)} each time`} />
          <Figure label="Last order" value={orders?.results[0] ? formatDate(orders.results[0].order_date) : "-"} />
          <Figure label="Customer since" value={formatDate(customer.created_at)} note={customer.customer_number} />
        </Figures>
      )}

      <Tabs items={[{ key: "orders", label: "Orders", count: orders?.count }, { key: "details", label: "Details" }, { key: "addresses", label: "Addresses" }, { key: "loyalty", label: "Loyalty" }]} active={tab} onChange={setTab} />

      {tab === "details" && (
        <Card>
          <CardBody className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
            <Fact label="Phone" value={phone} />
            <Fact label="Email" value={customer.email} />
            <Fact label="Group" value={customer.customer_group_name ?? ""} />
            <Fact label="Kind" value={statusLabel(customer.customer_type)} />
            {customer.company_name && <Fact label="Company" value={customer.company_name} />}
            {customer.tax_number && <Fact label="PAN or VAT number" value={customer.tax_number} />}
            {customer.date_of_birth && <Fact label="Birthday" value={formatDate(customer.date_of_birth)} />}
            {customer.notes && (
              <div className="col-span-full max-w-[65ch] border-t border-slate-100 pt-5">
                <Fact label="Notes" value={customer.notes} />
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {tab === "addresses" && (
        <AddressesPanel
          addresses={addresses?.results}
          types={[
            { value: "shipping", label: "Delivery" },
            { value: "billing", label: "Bills" },
            { value: "other", label: "Something else" },
          ]}
          toSomebody
          permissions={PERMISSIONS.customerAddress}
          add={(form) => customersApi.addAddress(customer.id, form)}
          remove={customerAddressesApi.remove}
          onChanged={invalidateAddresses}
        />
      )}

      {tab === "orders" && (
        <Card>
          <CardHeader title="Orders" />
          <CardBody tabIndex={0}>
            {!orders?.results.length ? (
              <NoneYet>No orders yet.</NoneYet>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
                  <tr>
                    <th className="py-2.5">Order</th>
                    <th className="py-2.5">Total</th>
                    <th className="py-2.5">Status</th>
                    <th className="py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.results.map((o) => (
                    <tr key={o.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/app/sales/${o.id}`)}>
                      <td className="py-2.5 font-medium text-slate-900">{o.order_number}</td>
                      <td className="py-2.5">{formatMoney(o.total_amount, o.currency)}</td>
                      <td className="py-2.5"><StatusBadge value={o.status} /></td>
                      <td className="py-2.5">{formatDate(o.order_date)}</td>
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
                <Fact label="Program" value={loyaltySummary.program_name} />
                <Fact label="Level" value={loyaltySummary.current_tier_name ?? "-"} />
                <Fact label="Points now" value={formatNumber(loyaltySummary.points_balance)} />
                <Fact label="Points ever earned" value={formatNumber(loyaltySummary.lifetime_points_earned)} />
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

    </div>
  );
}
