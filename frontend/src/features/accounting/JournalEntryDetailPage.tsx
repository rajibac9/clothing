import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { journalEntriesApi } from "@/api/services/accounting";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function JournalEntryDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { push } = useToast();

  const { data: entry, isLoading } = useQuery({ queryKey: ["journal-entries", id], queryFn: () => journalEntriesApi.get(id!) });

  const post = useMutation({
    mutationFn: () => journalEntriesApi.post(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["journal-entries"] });
      push({ variant: "success", title: "Journal entry posted" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't post entry", description: friendlyErrorMessage(err) }),
  });

  const reverse = useMutation({
    mutationFn: () => journalEntriesApi.reverse(id!),
    onSuccess: (reversal) => {
      void queryClient.invalidateQueries({ queryKey: ["journal-entries"] });
      push({ variant: "success", title: "Reversal entry created", description: reversal.journal_number });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't reverse entry", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !entry) return <FullPageSpinner />;
  const isBalanced = entry.total_debit === entry.total_credit;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={entry.journal_number}
        breadcrumbs={[{ label: "Accounting", to: "/app/accounting" }, { label: entry.journal_number }]}
        action={
          <div className="flex items-center gap-2">
            <Badge status={statusVariant(entry.status)}>{entry.status}</Badge>
            {entry.status === "draft" && (
              <Can code={PERMISSIONS.accountingJournal.post}>
                <Button disabled={!isBalanced} loading={post.isPending} onClick={() => post.mutate()}>Post Entry</Button>
              </Can>
            )}
            {entry.status === "posted" && !entry.reverses_id && (
              <Can code={PERMISSIONS.accountingJournal.reverse}>
                <Button variant="outline" loading={reverse.isPending} onClick={() => reverse.mutate()}>Reverse</Button>
              </Can>
            )}
          </div>
        }
      />

      <Card>
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Entry Date" value={formatDateTime(entry.entry_date)} />
          <Field label="Period" value={entry.accounting_period_name} />
          <Field label="Reference" value={entry.reference || "-"} />
          <Field label="Created By" value={entry.created_by_email ?? "-"} />
          {entry.posted_by_email && <Field label="Posted By" value={entry.posted_by_email} />}
          {entry.posted_at && <Field label="Posted At" value={formatDateTime(entry.posted_at)} />}
          {entry.source_type && <Field label="Source" value={entry.source_type} />}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Lines" />
        <CardBody>
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400"><tr><th className="py-1.5">Account</th><th className="py-1.5">Description</th><th className="py-1.5">Debit</th><th className="py-1.5">Credit</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {entry.lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-1.5">{l.account_code} — {l.account_name}</td>
                  <td className="py-1.5">{l.description || "-"}</td>
                  <td className="py-1.5">{Number(l.debit) > 0 ? formatMoney(l.debit, l.currency) : "-"}</td>
                  <td className="py-1.5">{Number(l.credit) > 0 ? formatMoney(l.credit, l.currency) : "-"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className={`border-t border-slate-200 font-semibold ${isBalanced ? "text-slate-900" : "text-danger-600"}`}>
                <td className="py-1.5" colSpan={2}>Total {isBalanced ? "" : "(unbalanced)"}</td>
                <td className="py-1.5">{formatMoney(entry.total_debit)}</td>
                <td className="py-1.5">{formatMoney(entry.total_credit)}</td>
              </tr>
            </tfoot>
          </table>
        </CardBody>
      </Card>

      {entry.description && (
        <Card>
          <CardHeader title="Description" />
          <CardBody className="text-sm text-slate-700">{entry.description}</CardBody>
        </Card>
      )}
    </div>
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
