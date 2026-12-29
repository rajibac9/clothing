import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Plus } from "lucide-react";
import { useState } from "react";

import { documentsApi } from "@/api/services/documents";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { SalesOrderPicker } from "@/components/patterns/SalesOrderPicker";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import type { Document } from "@/types/documents";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

const GENERATABLE_TYPES = [
  { value: "sales_invoice", label: "Sales Invoice" },
  { value: "sales_receipt", label: "Sales Receipt" },
  { value: "sales_credit_note", label: "Credit Note (from a Return)" },
  { value: "purchase_order", label: "Purchase Order" },
];

export function DocumentsListPage() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [generateOpen, setGenerateOpen] = useState(false);

  const { data: usage } = useQuery({ queryKey: ["documents", "storage-usage"], queryFn: () => documentsApi.storageUsage() });

  const open = useMutation({
    mutationFn: documentsApi.openDocument,
    onError: (err) => push({ variant: "error", title: "Couldn't open document", description: friendlyErrorMessage(err) }),
  });

  return (
    <div className="flex flex-col gap-4">
      {usage && (
        <Card>
          <CardBody className="flex items-center justify-between gap-4">
            <div className="flex-1">
              <p className="text-xs uppercase tracking-wide text-slate-400">Storage Used</p>
              <div className="mt-1 h-2 w-full max-w-md overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full ${usage.percent_used > 90 ? "bg-danger-500" : usage.percent_used > 70 ? "bg-warning-500" : "bg-brand-500"}`} style={{ width: `${Math.min(usage.percent_used, 100)}%` }} />
              </div>
              <p className="mt-1 text-xs text-slate-500">{(usage.bytes_used / 1_048_576).toFixed(1)} MB of {(usage.quota_bytes / 1_048_576).toFixed(0)} MB used ({usage.percent_used.toFixed(1)}%)</p>
            </div>
          </CardBody>
        </Card>
      )}

      <ResourceListPage<Document>
        title="Documents"
        description="Generated invoices, receipts, and other business documents."
        queryKey="documents"
        listFn={documentsApi.list}
        rowKey={(d) => d.id}
        emptyTitle="No documents yet"
        headerAction={
          <Can code={PERMISSIONS.document.generate}>
            <Button onClick={() => setGenerateOpen(true)}>
              <Plus className="h-4 w-4" /> Generate Document
            </Button>
          </Can>
        }
        columns={[
          { key: "title", header: "Document", render: (d) => <span className="font-medium text-slate-900">{d.title}</span> },
          { key: "document_type", header: "Type", render: (d) => <span className="capitalize">{d.document_type.replace(/_/g, " ")}</span> },
          { key: "reference_number", header: "Reference", render: (d) => d.reference_number || "-" },
          { key: "status", header: "Status", render: (d) => <Badge status={statusVariant(d.status)}>{d.status}</Badge> },
          { key: "created_at", header: "Created", render: (d) => formatDate(d.created_at) },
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
  const [documentType, setDocumentType] = useState("sales_invoice");
  const [order, setOrder] = useState<{ id: string; label: string } | null>(null);
  const [manualId, setManualId] = useState("");

  const needsOrderPicker = documentType === "sales_invoice" || documentType === "sales_receipt";
  const entityId = needsOrderPicker ? order?.id : manualId;

  const mutation = useMutation({
    mutationFn: () => documentsApi.generate(documentType, entityId!),
    onSuccess: (doc) => {
      onGenerated();
      push({ variant: "success", title: "Document generated", description: doc.title });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't generate document", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Generate Document"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!entityId} loading={mutation.isPending} onClick={() => mutation.mutate()}>Generate</Button></>}
    >
      <div className="flex flex-col gap-4">
        <Select label="Document Type" options={GENERATABLE_TYPES} value={documentType} onChange={(e) => { setDocumentType(e.target.value); setOrder(null); setManualId(""); }} />
        {needsOrderPicker ? (
          <SalesOrderPicker value={order} onChange={setOrder} />
        ) : (
          <Input
            label={documentType === "purchase_order" ? "Purchase Order ID" : "Sales Return ID"}
            hint="The record's own ID (UUID)"
            value={manualId}
            onChange={(e) => setManualId(e.target.value)}
          />
        )}
      </div>
    </Modal>
  );
}
