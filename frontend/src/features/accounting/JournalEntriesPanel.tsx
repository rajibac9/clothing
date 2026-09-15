import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { journalEntriesApi } from "@/api/services/accounting";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import type { JournalEntry } from "@/types/accounting";
import { formatDate, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function JournalEntriesPanel() {
  const navigate = useNavigate();
  return (
    <ResourceListPage<JournalEntry>
      queryKey="journal-entries"
      listFn={journalEntriesApi.list}
      rowKey={(j) => j.id}
      onRowClick={(j) => navigate(`/app/accounting/journals/${j.id}`)}
      searchPlaceholder="Search by journal number, reference..."
      emptyTitle="No journal entries yet"
      headerAction={
        <Can code={PERMISSIONS.accountingJournal.create}>
          <Button size="sm" onClick={() => navigate("/app/accounting/journals/new")}>
            <Plus className="h-4 w-4" /> New Journal Entry
          </Button>
        </Can>
      }
      columns={[
        { key: "journal_number", header: "Journal #", render: (j) => <span className="font-medium text-slate-900">{j.journal_number}</span> },
        { key: "entry_date", header: "Date", render: (j) => formatDate(j.entry_date) },
        { key: "description", header: "Description", render: (j) => j.description || "-" },
        { key: "total_debit", header: "Amount", render: (j) => formatMoney(j.total_debit) },
        { key: "status", header: "Status", render: (j) => <Badge status={statusVariant(j.status)}>{j.status}</Badge> },
      ]}
    />
  );
}
