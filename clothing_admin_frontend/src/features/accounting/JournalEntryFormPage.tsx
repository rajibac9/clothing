import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { accountsApi, journalEntriesApi } from "@/api/services/accounting";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney } from "@/utils/format";
import type { JournalEntryLineInput } from "@/types/accounting";

interface DraftLine extends JournalEntryLineInput {
  accountLabel: string;
}

/** A journal entry only balances (and can only be posted) if total debit
 * equals total credit -- checked client-side purely as a UX guard
 * before submitting; the backend re-validates the same rule for real. */
export function JournalEntryFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();

  const { data: accounts } = useQuery({ queryKey: ["accounting-accounts", "postable"], queryFn: () => accountsApi.list({ page_size: 200, ordering: "code" }) });
  const postableAccounts = (accounts?.results ?? []).filter((a) => a.allow_posting);

  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [pendingAccount, setPendingAccount] = useState("");
  const [pendingDebit, setPendingDebit] = useState("");
  const [pendingCredit, setPendingCredit] = useState("");
  const [pendingDescription, setPendingDescription] = useState("");

  const addLine = () => {
    if (!pendingAccount || (!pendingDebit && !pendingCredit)) return;
    const account = postableAccounts.find((a) => a.id === pendingAccount);
    setLines((prev) => [
      ...prev,
      { accountLabel: account ? `${account.code} — ${account.name}` : "", account_id: pendingAccount, debit: pendingDebit || "0", credit: pendingCredit || "0", description: pendingDescription },
    ]);
    setPendingAccount("");
    setPendingDebit("");
    setPendingCredit("");
    setPendingDescription("");
  };
  const removeLine = (i: number) => setLines((prev) => prev.filter((_, idx) => idx !== i));

  const totalDebit = lines.reduce((sum, l) => sum + Number(l.debit || 0), 0);
  const totalCredit = lines.reduce((sum, l) => sum + Number(l.credit || 0), 0);
  const isBalanced = lines.length > 0 && totalDebit === totalCredit;

  const mutation = useMutation({
    mutationFn: () =>
      journalEntriesApi.create({
        entry_date: entryDate,
        description,
        reference,
        lines: lines.map(({ accountLabel: _accountLabel, ...line }) => line),
      }),
    onSuccess: (entry) => {
      void queryClient.invalidateQueries({ queryKey: ["journal-entries"] });
      push({ variant: "success", title: "Journal entry created", description: entry.journal_number });
      navigate(`/app/accounting/journals/${entry.id}`);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create journal entry", description: friendlyErrorMessage(err) }),
  });

  const accountOptions = postableAccounts.map((a) => ({ value: a.id, label: `${a.code} ${a.name}` }));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <PageHeader title="Write an entry" description="Only for something the app cannot know. Sales, payments and expenses write themselves in." breadcrumbs={[{ label: "Accounting", to: "/app/accounting" }, { label: "New" }]} />

      {mutation.isError && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}

      <Card>
        <CardHeader title="Details" />
        <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Date" type="date" required value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
          <Input label="Reference" value={reference} onChange={(e) => setReference(e.target.value)} />
          <div className="sm:col-span-2">
            <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Entry" description="Debit and credit must come to the same amount." />
        <CardBody className="flex flex-col gap-3">
          {lines.length > 0 && (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium"><tr><th className="py-2.5">Account</th><th className="py-2.5 text-right">Debit</th><th className="py-2.5 text-right">Credit</th><th className="py-2.5" /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((l, i) => (
                  <tr key={i}>
                    <td className="py-2.5">{l.accountLabel}</td>
                    <td className="py-2.5 text-right">{Number(l.debit) > 0 ? formatMoney(l.debit!) : "-"}</td>
                    <td className="py-2.5 text-right">{Number(l.credit) > 0 ? formatMoney(l.credit!) : "-"}</td>
                    <td className="py-2.5 text-right"><button aria-label="Remove" title="Remove" type="button" onClick={() => removeLine(i)} className="text-slate-400 hover:text-danger-600"><Trash2 className="h-4 w-4" /></button></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className={`border-t border-slate-200 font-semibold ${isBalanced ? "text-slate-900" : "text-danger-600"}`}>
                  <td className="py-2.5">Total {isBalanced ? "" : "(the two sides differ)"}</td>
                  <td className="py-2.5 text-right">{formatMoney(totalDebit)}</td>
                  <td className="py-2.5 text-right">{formatMoney(totalCredit)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          )}

          <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-[2fr_1fr_1fr_auto]">
            <Select label="Account" placeholder="Select account" options={accountOptions} value={pendingAccount} onChange={(e) => setPendingAccount(e.target.value)} />
            <Input label="Debit" type="number" step="0.01" value={pendingDebit} onChange={(e) => setPendingDebit(e.target.value)} />
            <Input label="Credit" type="number" step="0.01" value={pendingCredit} onChange={(e) => setPendingCredit(e.target.value)} />
            <div className="flex items-end">
              <Button type="button" variant="outline" disabled={!pendingAccount} onClick={addLine}>Add</Button>
            </div>
            <div className="sm:col-span-4">
              <Input label="What for" value={pendingDescription} onChange={(e) => setPendingDescription(e.target.value)} />
            </div>
          </div>
        </CardBody>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => navigate(-1)}>Cancel</Button>
        <Button disabled={!isBalanced} loading={mutation.isPending} onClick={() => mutation.mutate()}>Save the entry</Button>
      </div>
    </div>
  );
}
