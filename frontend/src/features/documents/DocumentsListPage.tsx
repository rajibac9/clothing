import { useMutation } from "@tanstack/react-query";
import { Download } from "lucide-react";

import { documentsApi } from "@/api/services/documents";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import type { Document } from "@/types/documents";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function DocumentsListPage() {
  const { push } = useToast();
  const open = useMutation({
    mutationFn: documentsApi.openDocument,
    onError: (err) => push({ variant: "error", title: "Couldn't open document", description: friendlyErrorMessage(err) }),
  });

  return (
    <ResourceListPage<Document>
      title="Documents"
      description="Generated invoices, receipts, and other business documents."
      queryKey="documents"
      listFn={documentsApi.list}
      rowKey={(d) => d.id}
      emptyTitle="No documents yet"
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
  );
}
