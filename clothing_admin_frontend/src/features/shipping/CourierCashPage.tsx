import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";

import { shopCashApi, statementsApi } from "@/api/services/cash";
import { useTenant } from "@/app/providers/TenantProvider";
import { PageHeader } from "@/components/layout/PageHeader";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import type { Column } from "@/components/tables/DataTable";
import { Alert } from "@/components/ui/Alert";
import { Card, CardBody } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import { useUrlState } from "@/hooks/useUrlState";
import type { CashParcel, Statement, StatementLine } from "@/types/cash";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney, formatRelative } from "@/utils/format";
import { PayShops } from "./PayShops";
import { StatementForm } from "./StatementForm";

/** The cash riders collect: who has it now, and when it reached the shop. */
export function CourierCashPage() {
  const isPlatformAdmin = useTenant().role === "superadmin";
  const [tab, setTab] = useUrlState("tab", "shop", "list");
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Courier Cash" description="The cash riders collect at the door: with the courier, on its way to the shop, or paid out." />
      {isPlatformAdmin && (
        <Tabs
          items={[
            { key: "shop", label: "This shop" },
            { key: "enter", label: "Enter a statement" },
            { key: "pay", label: "Pay the shops" },
            { key: "statements", label: "All statements" },
          ]}
          active={tab}
          onChange={setTab}
        />
      )}
      {tab === "shop" && <ThisShop />}
      {tab === "enter" && <StatementForm onDone={() => setTab("pay")} />}
      {tab === "pay" && <PayShops />}
      {tab === "statements" && <Statements />}
    </div>
  );
}

const orderLink = (row: { sales_order_id: string; order_number: string }) => (
  <Link to={`/app/sales/${row.sales_order_id}`} className="font-medium text-brand-600 hover:underline">
    {row.order_number}
  </Link>
);

function ThisShop() {
  const { data, error } = useQuery({ queryKey: ["courier-cash", "summary"], queryFn: shopCashApi.summary });
  if (error) return <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;
  const boxes = data && [
    { label: "On the way to shoppers", row: data.on_the_way, note: "The riders still have to collect it." },
    { label: "With the courier", row: data.with_courier, note: data.with_courier.since ? `The oldest was delivered ${formatRelative(data.with_courier.since)}.` : "Delivered, not paid over yet." },
    { label: "To be paid to you", row: data.to_be_paid_out, note: "The courier paid it over, less its fees." },
  ];
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        {boxes?.map(({ label, row, note }) => (
          <Card key={label}>
            <CardBody>
              <h2 className="text-sm text-slate-600">{label}</h2>
              <p className="mt-1 text-xl font-semibold text-slate-900">{formatMoney(row.amount)}</p>
              <p className="mt-1 text-xs text-slate-500">
                {row.parcels} {row.parcels === 1 ? "parcel" : "parcels"}. {note}
              </p>
            </CardBody>
          </Card>
        ))}
      </div>
      {Boolean(data?.payouts.length) && (
        <Card>
          <CardBody>
            <h2 className="text-sm font-semibold text-slate-900">Paid to you</h2>
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {data!.payouts.map((p) => (
                <li key={p.id} className="flex justify-between gap-4 py-2">
                  <span>
                    {formatDate(p.paid_on)} <span className="text-slate-500">{p.reference}</span>
                  </span>
                  <span className="font-medium text-slate-900">{formatMoney(p.amount)}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}
      <h2 className="mt-2 text-sm font-semibold text-slate-900">Delivered, waiting for the courier</h2>
      <ResourceListPage<CashParcel>
        queryKey="courier-cash-parcels"
        listFn={shopCashApi.parcels}
        rowKey={(p) => p.id}
        emptyTitle="The courier owes this shop nothing"
        columns={[
          { key: "order", header: "Order", render: orderLink },
          { key: "who", header: "Shopper", render: (p) => p.recipient_name },
          { key: "courier", header: "Courier", render: (p) => `${p.courier_name} ${p.courier_order_id}` },
          { key: "delivered", header: "Delivered", render: (p) => formatRelative(p.delivered_at) },
          { key: "due", header: "Cash", numeric: true, render: (p) => formatMoney(p.cash_due) },
        ]}
      />
      <h2 className="mt-2 text-sm font-semibold text-slate-900">Settled</h2>
      <ResourceListPage<StatementLine> name="settled" queryKey="courier-cash-lines" listFn={shopCashApi.lines} rowKey={(l) => l.id} emptyTitle="No statement has named a parcel of this shop yet" columns={LINE_COLUMNS} />
    </>
  );
}

const LINE_COLUMNS: Column<StatementLine>[] = [
  { key: "order", header: "Order", render: orderLink },
  { key: "statement", header: "Statement", render: (l) => `${l.statement}, ${formatDate(l.paid_on)}` },
  { key: "received", header: "Received", numeric: true, render: (l) => formatMoney(l.received) },
  { key: "fee", header: "Fee", numeric: true, render: (l) => formatMoney(l.fee) },
  {
    key: "short",
    header: "Missing",
    render: (l) => (
      <>
        {Number(l.short) > 0 && `${formatMoney(l.short)}. ${l.shortfall_words}. `}
        {Number(l.paid_twice) > 0 && <span className="font-medium text-danger-600">The shopper paid twice: send back {formatMoney(l.paid_twice)}.</span>}
      </>
    ),
  },
  { key: "payout", header: "Paid to the shop", render: (l) => l.payout_reference ?? "Not yet" },
];

function Statements() {
  const [open, setOpen] = useState<Statement | null>(null);
  const { data, error } = useQuery({ queryKey: ["courier-statement", open?.id], queryFn: () => statementsApi.get(open!.id), enabled: Boolean(open) });
  return (
    <>
      <ResourceListPage<Statement>
        queryKey="courier-statements"
        listFn={statementsApi.list}
        rowKey={(s) => s.id}
        onRowClick={setOpen}
        emptyTitle="No statement has been entered yet"
        columns={[
          { key: "reference", header: "Statement", render: (s) => <span className="font-medium text-slate-900">{s.reference}</span> },
          { key: "courier", header: "Courier", render: (s) => s.courier_name },
          { key: "paid_on", header: "Paid on", render: (s) => formatDate(s.paid_on) },
          { key: "received", header: "Cash", numeric: true, render: (s) => formatMoney(s.received) },
          { key: "fees", header: "Fees", numeric: true, render: (s) => formatMoney(s.fees) },
        ]}
      />
      {open && (
        <Modal open onClose={() => setOpen(null)} title={`${open.courier_name} ${open.reference}`} description={open.note || undefined} size="xl">
          {error && <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>}
          <ul className="divide-y divide-slate-100 text-sm text-slate-700">
            {data?.lines?.map((l) => (
              <li key={l.id} className="flex flex-wrap justify-between gap-x-4 py-2">
                <span>
                  {l.shop_name}, order {l.order_number} <span className="text-slate-500">{l.courier_order_id}</span>
                </span>
                <span>
                  {formatMoney(l.received)} less {formatMoney(l.fee)}
                  {Number(l.short) > 0 && `, ${formatMoney(l.short)} missing (${l.shortfall_words.toLowerCase()})`}
                </span>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}
