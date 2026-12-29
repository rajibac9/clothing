import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { statementsApi } from "@/api/services/cash";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { Alert } from "@/components/ui/Alert";
import { Modal } from "@/components/ui/Modal";
import type { Statement } from "@/types/cash";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney } from "@/utils/format";

/** Every statement entered, and the parcels each one paid for. */
export function Statements() {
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
