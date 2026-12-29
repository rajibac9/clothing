import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Plus } from "lucide-react";
import { useState } from "react";

import { documentsApi } from "@/api/services/documents";
import { purchasingApi } from "@/api/services/purchasing";
import { returnsApi } from "@/api/services/returns";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { SalesOrderPicker } from "@/components/patterns/SalesOrderPicker";
import { SearchPicker, type Found } from "@/components/patterns/SearchPicker";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import type { Document } from "@/types/documents";
import { friendlyErrorMessage } from "@/utils/apiError";
import { statusLabel } from "@/utils/statusVariant";
import { formatDate, formatMoney } from "@/utils/format";

const KINDS = [
  { value: "sales_invoice", label: "Bill for an order" },
  { value: "sales_receipt", label: "Receipt for an order" },
  { value: "sales_credit_note", label: "Credit note for a return" },
  { value: "purchase_order", label: "Purchase, to send to a supplier" },
];
const KIND_WORDS: Record<string, string> = { sales_invoice: "Bill", sales_receipt: "Receipt", sales_credit_note: "Credit note", purchase_order: "Purchase" };

export function DocumentsListPage() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [generateOpen, setGenerateOpen] = useState(false);

  const { data: usage } = useQuery({ queryKey: ["documents", "storage-usage"], queryFn: () => documentsApi.storageUsage() });

  const open = useMutation({
    mutationFn: documentsApi.openDocument,
    onError: (err) => push({ variant: "error", title: "Couldn't open it", description: friendlyErrorMessage(err) }),
  });

  return (
    <div className="flex flex-col gap-4">
      <ResourceListPage<Document>
        title="Documents"
        description="Every bill and receipt you made."
        queryKey="documents"
        listFn={documentsApi.list}
        rowKey={(d) => d.id}
        emptyTitle="No documents yet"
        emptyDescription="Every bill and receipt you print is kept here, so you can open it again months later."
        headerAction={
          <Can code={PERMISSIONS.document.generate}>
            <Button onClick={() => setGenerateOpen(true)}>
              <Plus className="h-4 w-4" /> Make a document
            </Button>
          </Can>
        }
        columns={[
          { key: "title", header: "Document", render: (d) => <span className="font-medium text-slate-900">{d.title}</span> },
          { key: "document_type", header: "Kind", render: (d) => KIND_WORDS[d.document_type] ?? statusLabel(d.document_type) },
          { key: "reference_number", header: "For", render: (d) => d.reference_number || "-" },
          { key: "status", header: "Status", render: (d) => <StatusBadge value={d.status} /> },
          { key: "created_at", header: "Made on", render: (d) => formatDate(d.created_at) },
          {
            key: "actions",
            header: "",
            className: "text-right",
            render: (d) => (
              <Can code={PERMISSIONS.document.download}>
                <Button size="sm" variant="outline" loading={open.isPending} onClick={() => open.mutate(d.id)}>
                  <Download className="h-3.5 w-3.5" /> Open
                </Button>
              </Can>
            ),
          },
        ]}
      />

      {usage && (
        <div className="flex flex-wrap items-center gap-3 text-[13px] text-slate-500">
          <div className="h-1.5 w-40 overflow-hidden rounded-full bg-slate-200">
            <div className={`h-full rounded-full ${usage.percent_used > 90 ? "bg-danger-500" : usage.percent_used > 70 ? "bg-warning-500" : "bg-brand-500"}`} style={{ width: `${Math.min(usage.percent_used, 100)}%` }} />
          </div>
          {(usage.bytes_used / 1_048_576).toFixed(1)} MB of {(usage.quota_bytes / 1_048_576).toFixed(0)} MB used
        </div>
      )}

      {generateOpen && (
        <GenerateDocumentModal
          onClose={() => setGenerateOpen(false)}
          onGenerated={() => {
            void queryClient.invalidateQueries({ queryKey: ["documents"] });
            setGenerateOpen(false);
          }}
        />
      )}
    </div>
  );
}

function GenerateDocumentModal({ onClose, onGenerated }: { onClose: () => void; onGenerated: () => void }) {
  const { push } = useToast();
  const [kind, setKind] = useState("sales_invoice");
  const [picked, setPicked] = useState<{ id: string; label: string } | null>(null);
  const pick = (found: Found | null) => setPicked(found && { id: found.id, label: found.title });

  const making = useMutation({
    mutationFn: () => documentsApi.generate(kind, picked!.id),
    onSuccess: (doc) => {
      onGenerated();
      push({ variant: "success", title: "Document made", description: doc.title });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't make the document", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Make a document"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!picked} loading={making.isPending} onClick={() => making.mutate()}>
            Make it
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Select
          label="What do you need?"
          options={KINDS}
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setPicked(null);
          }}
        />
        {(kind === "sales_invoice" || kind === "sales_receipt") && <SalesOrderPicker value={picked} onChange={setPicked} />}
        {kind === "purchase_order" && (
          <SearchPicker
            label="Purchase"
            required
            placeholder="Search by number or supplier"
            picked={picked?.label ?? null}
            source="purchases"
            search={async (search) => (await purchasingApi.list({ search, page_size: 8 })).results.map((p) => ({ id: p.id, title: `${p.po_number}, ${p.supplier_name}`, note: `${statusLabel(p.status)}, ${formatDate(p.order_date)}` }))}
            onPick={pick}
          />
        )}
        {kind === "sales_credit_note" && (
          <SearchPicker
            label="Return"
            required
            placeholder="Search by return or order number"
            picked={picked?.label ?? null}
            source="returns"
            search={async (search) => (await returnsApi.list({ search, page_size: 8 })).results.map((r) => ({ id: r.id, title: `${r.return_number}, for ${r.sales_order_number}`, note: `${statusLabel(r.status)}, ${formatMoney(r.total_refund_amount)}` }))}
            onPick={pick}
          />
        )}
      </div>
    </Modal>
  );
}
