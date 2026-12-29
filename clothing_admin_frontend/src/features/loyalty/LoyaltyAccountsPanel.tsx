import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { loyaltyAccountsApi } from "@/api/services/loyalty";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatNumber } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";
import type { LoyaltyAccount } from "@/types/loyalty";

export function LoyaltyAccountsPanel() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [ledgerAccount, setLedgerAccount] = useState<LoyaltyAccount | null>(null);
  const [adjustAccount, setAdjustAccount] = useState<LoyaltyAccount | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ["loyalty-accounts"], queryFn: () => loyaltyAccountsApi.list({ page_size: 50 }) });
  const { data: transactions } = useQuery({
    queryKey: ["loyalty-transactions", ledgerAccount?.id],
    queryFn: () => loyaltyAccountsApi.transactions(ledgerAccount!.id, { page_size: 20 }),
    enabled: !!ledgerAccount,
  });

  const lifecycle = useMutation({
    mutationFn: (vars: { fn: (id: string) => Promise<unknown>; id: string }) => vars.fn(vars.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["loyalty-accounts"] });
      push({ variant: "success", title: "Account updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update account", description: friendlyErrorMessage(err) }),
  });

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        {isLoading ? (
          <TableSkeleton cols={6} />
        ) : !data?.results.length ? (
          <p className="py-6 text-center text-sm text-slate-500">No loyalty accounts yet. Enroll a customer from their profile.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400">
              <tr>
                <th className="py-1.5">Customer</th>
                <th className="py-1.5">Program</th>
                <th className="py-1.5">Tier</th>
                <th className="py-1.5">Points</th>
                <th className="py-1.5">Status</th>
                <th className="py-1.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.results.map((a) => (
                <tr key={a.id}>
                  <td className="py-1.5 font-medium text-slate-900">{a.customer_name}</td>
                  <td className="py-1.5">{a.program_name}</td>
                  <td className="py-1.5">{a.current_tier_name ?? "-"}</td>
                  <td className="py-1.5">{formatNumber(a.points_balance)}</td>
                  <td className="py-1.5"><Badge status={statusVariant(a.status)}>{a.status}</Badge></td>
                  <td className="py-1.5 text-right">
                    <div className="flex justify-end gap-3 text-xs font-medium">
                      <button type="button" onClick={() => setLedgerAccount(a)} className="text-brand-600 hover:underline">History</button>
                      <Can code={PERMISSIONS.loyaltyAccount.adjust}>
                        <button type="button" onClick={() => setAdjustAccount(a)} className="text-brand-600 hover:underline">Adjust</button>
                      </Can>
                      {a.status === "active" && (
                        <Can code={PERMISSIONS.loyaltyAccount.suspend}>
                          <button type="button" onClick={() => lifecycle.mutate({ fn: loyaltyAccountsApi.suspend, id: a.id })} className="text-danger-600 hover:underline">Suspend</button>
                        </Can>
                      )}
                      {a.status === "suspended" && (
                        <Can code={PERMISSIONS.loyaltyAccount.activate}>
                          <button type="button" onClick={() => lifecycle.mutate({ fn: loyaltyAccountsApi.activate, id: a.id })} className="text-brand-600 hover:underline">Reactivate</button>
                        </Can>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>

      <Modal open={!!ledgerAccount} onClose={() => setLedgerAccount(null)} title={`Points History — ${ledgerAccount?.customer_name ?? ""}`} size="lg">
        {!transactions?.results.length ? (
          <p className="py-6 text-center text-sm text-slate-500">No transactions recorded yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400">
              <tr>
                <th className="py-1.5">Type</th>
                <th className="py-1.5">Points</th>
                <th className="py-1.5">Balance After</th>
                <th className="py-1.5">Reason</th>
                <th className="py-1.5">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.results.map((t) => (
                <tr key={t.id}>
                  <td className="py-1.5 capitalize">{t.transaction_type.toLowerCase()}</td>
                  <td className="py-1.5">{t.points > 0 ? "+" : ""}{t.points}</td>
                  <td className="py-1.5">{t.balance_after}</td>
                  <td className="py-1.5">{t.reason}</td>
                  <td className="py-1.5">{formatDateTime(t.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Modal>

      {adjustAccount && (
        <AdjustPointsModal
          account={adjustAccount}
          onClose={() => setAdjustAccount(null)}
          onDone={() => {
            void queryClient.invalidateQueries({ queryKey: ["loyalty-accounts"] });
            setAdjustAccount(null);
          }}
        />
      )}
    </Card>
  );
}

function AdjustPointsModal({ account, onClose, onDone }: { account: LoyaltyAccount; onClose: () => void; onDone: () => void }) {
  const { push } = useToast();
  const [direction, setDirection] = useState<"add" | "subtract">("add");
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");

  const mutation = useMutation({
    mutationFn: () => loyaltyAccountsApi.adjust(account.id, { points: direction === "add" ? Number(points) : -Number(points), reason }),
    onSuccess: () => {
      onDone();
      push({ variant: "success", title: "Points adjusted" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't adjust points", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Adjust Points — ${account.customer_name}`}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!points || !reason} loading={mutation.isPending} onClick={() => mutation.mutate()}>Apply Adjustment</Button></>}
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-slate-500">Current balance: {formatNumber(account.points_balance)} points</p>
        <Select label="Direction" options={[{ value: "add", label: "Add points" }, { value: "subtract", label: "Deduct points" }]} value={direction} onChange={(e) => setDirection(e.target.value as "add" | "subtract")} />
        <Input label="Points" type="number" min="1" required value={points} onChange={(e) => setPoints(e.target.value)} />
        <Textarea label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}
