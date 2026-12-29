import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { journalEntriesApi } from "@/api/services/accounting";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Fact } from "@/components/ui/Fact";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { statusLabel } from "@/utils/statusVariant";
import { formatDate, formatDateTime, formatMoney } from "@/utils/format";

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
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={entry.status} />
            {entry.status === "draft" && (
              <Can code={PERMISSIONS.accountingJournal.post}>
                <Button disabled={!isBalanced} loading={post.isPending} onClick={() => post.mutate()}>Write it into the books</Button>
              </Can>
            )}
            {entry.status === "posted" && !entry.reverses_id && (
              <Can code={PERMISSIONS.accountingJournal.reverse}>
                <Button variant="outline" loading={reverse.isPending} onClick={() => reverse.mutate()}>Undo with a second entry</Button>
              </Can>
            )}
          </div>
        }
      />

      <Card>
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Fact label="Date" value={formatDate(entry.entry_date)} />
          <Fact label="Period" value={entry.accounting_period_name} />
          <Fact label="Reference" value={entry.reference || "-"} />
          <Fact label="Written by" value={entry.created_by_email ?? "-"} />
          {entry.posted_by_email && <Fact label="Posted by" value={entry.posted_by_email} />}
          {entry.posted_at && <Fact label="Posted on" value={formatDateTime(entry.posted_at)} />}
          {entry.source_type && <Fact label="Comes from" value={statusLabel(entry.source_type)} />}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Entry" />
        <CardBody>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium"><tr><th className="py-2.5">Account</th><th className="py-2.5">Description</th><th className="py-2.5 text-right">Debit</th><th className="py-2.5 text-right">Credit</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {entry.lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5"><span className="mr-2 text-slate-500">{l.account_code}</span>{l.account_name}</td>
                  <td className="py-2.5">{l.description || "-"}</td>
                  <td className="py-2.5 text-right">{Number(l.debit) > 0 ? formatMoney(l.debit, l.currency) : "-"}</td>
                  <td className="py-2.5 text-right">{Number(l.credit) > 0 ? formatMoney(l.credit, l.currency) : "-"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className={`border-t border-slate-200 font-semibold ${isBalanced ? "text-slate-900" : "text-danger-600"}`}>
                <td className="py-2.5" colSpan={2}>Total {isBalanced ? "" : "(the two sides differ)"}</td>
                <td className="py-2.5 text-right">{formatMoney(entry.total_debit)}</td>
                <td className="py-2.5 text-right">{formatMoney(entry.total_credit)}</td>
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
