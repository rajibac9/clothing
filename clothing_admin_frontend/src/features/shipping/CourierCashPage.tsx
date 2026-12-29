import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { shopCashApi } from "@/api/services/cash";
import { PageHeader } from "@/components/layout/PageHeader";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import type { Column } from "@/components/tables/DataTable";
import { Alert } from "@/components/ui/Alert";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Figure, Figures } from "@/components/ui/Figures";
import type { CashParcel, StatementLine } from "@/types/cash";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney, formatRelative } from "@/utils/format";

/** The cash riders collect: who has it now, and when it reached the shop. */
export function CourierCashPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Courier cash" description="The cash riders collect at the door: with the courier, on its way to you, or paid out." />
      <ThisShop />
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
      <Figures className="sm:grid-cols-3 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
        {boxes?.map(({ label, row, note }) => (
          <Figure
            key={label}
            label={label}
            value={formatMoney(row.amount)}
            note={`${row.parcels} ${row.parcels === 1 ? "parcel" : "parcels"}. ${note}`}
          />
        ))}
      </Figures>
      {Boolean(data?.payouts.length) && (
        <Card>
          <CardHeader title="Paid to you" />
          <CardBody>
            <ul className="divide-y divide-slate-100 text-sm">
              {data?.payouts.map((p) => (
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
      <h2 className="mt-3 text-base font-semibold text-slate-900">Delivered, waiting for the courier</h2>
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
      <h2 className="mt-3 text-base font-semibold text-slate-900">Settled</h2>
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
