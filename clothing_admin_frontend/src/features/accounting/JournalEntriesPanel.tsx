import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { journalEntriesApi } from "@/api/services/accounting";
import { Button } from "@/components/ui/Button";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import type { JournalEntry } from "@/types/accounting";
import { formatDate, formatMoney } from "@/utils/format";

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
      emptyDescription="Sales, payments and expenses write themselves in here. Add one by hand only for something the app cannot know."
      headerAction={
        <Can code={PERMISSIONS.accountingJournal.create}>
          <Button onClick={() => navigate("/app/accounting/journals/new")}>
            <Plus className="h-4 w-4" /> Write an entry
          </Button>
        </Can>
      }
      columns={[
        { key: "journal_number", header: "Number", render: (j) => <span className="font-medium text-slate-900">{j.journal_number}</span> },
        { key: "entry_date", header: "Date", render: (j) => formatDate(j.entry_date) },
        { key: "description", header: "Description", render: (j) => j.description || "-" },
        { key: "total_debit", header: "Amount", numeric: true, render: (j) => formatMoney(j.total_debit) },
        { key: "status", header: "Status", render: (j) => <StatusBadge value={j.status} /> },
      ]}
    />
  );
}
