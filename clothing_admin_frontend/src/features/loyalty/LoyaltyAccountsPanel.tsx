import { Medal } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { loyaltyAccountsApi } from "@/api/services/loyalty";
import { Button } from "@/components/ui/Button";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { Panel } from "@/components/patterns/Panel";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { useCan } from "@/permissions/useCan";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatNumber } from "@/utils/format";
import type { LoyaltyAccount } from "@/types/loyalty";

export function LoyaltyAccountsPanel() {
  const { push } = useToast();
  const { can } = useCan();
  const queryClient = useQueryClient();
  const [ledgerAccount, setLedgerAccount] = useState<LoyaltyAccount | null>(null);
  const [adjustAccount, setAdjustAccount] = useState<LoyaltyAccount | null>(null);

  const { data } = useQuery({ queryKey: ["loyalty-accounts"], queryFn: () => loyaltyAccountsApi.list({ page_size: 50 }) });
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
    <>
      <Panel
        title="Members"
        icon={Medal}
        rows={data?.results}
        empty={{ title: "No members yet", description: "Open a customer and add them. From then on every purchase earns points." }}
      >
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
              <tr>
                <th className="py-2.5">Customer</th>
                <th className="py-2.5">Program</th>
                <th className="py-2.5">Level</th>
                <th className="py-2.5">Points</th>
                <th className="py-2.5">Status</th>
                <th className="py-2.5"><span className="sr-only">More</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.results.map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 font-medium text-slate-900">{a.customer_name}</td>
                  <td className="py-2.5">{a.program_name}</td>
                  <td className="py-2.5">{a.current_tier_name ?? "None yet"}</td>
                  <td className="py-2.5">{formatNumber(a.points_balance)}</td>
                  <td className="py-2.5"><StatusBadge value={a.status} /></td>
                  <td className="py-2.5 text-right">
                    <MoreMenu
                      label={`More for ${a.customer_name}`}
                      actions={[
                        { label: "Points so far", onClick: () => setLedgerAccount(a) },
                        can(PERMISSIONS.loyaltyAccount.adjust) && { label: "Change the points", onClick: () => setAdjustAccount(a) },
                        a.status === "suspended" && can(PERMISSIONS.loyaltyAccount.activate) && { label: "Start again", onClick: () => lifecycle.mutate({ fn: loyaltyAccountsApi.activate, id: a.id }) },
                        a.status === "active" && can(PERMISSIONS.loyaltyAccount.suspend) && { label: "Pause", danger: true, onClick: () => lifecycle.mutate({ fn: loyaltyAccountsApi.suspend, id: a.id }) },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
      </Panel>

      <Modal open={!!ledgerAccount} onClose={() => setLedgerAccount(null)} title={`Points of ${ledgerAccount?.customer_name ?? ""}`} size="lg">
        {!transactions?.results.length ? (
          <NoneYet>No points yet.</NoneYet>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
              <tr>
                <th className="py-2.5">Type</th>
                <th className="py-2.5">Points</th>
                <th className="py-2.5">Then had</th>
                <th className="py-2.5">Reason</th>
                <th className="py-2.5">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.results.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 capitalize">{t.transaction_type.toLowerCase()}</td>
                  <td className="py-2.5">{t.points > 0 ? "+" : ""}{t.points}</td>
                  <td className="py-2.5">{t.balance_after}</td>
                  <td className="py-2.5">{t.reason}</td>
                  <td className="py-2.5">{formatDateTime(t.created_at)}</td>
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
    </>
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
      push({ variant: "success", title: "Points changed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't change the points", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Change the points of ${account.customer_name}`}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!points || !reason} loading={mutation.isPending} onClick={() => mutation.mutate()}>Change the points</Button></>}
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-slate-500">They have {formatNumber(account.points_balance)} points now.</p>
        <Select label="What to do" options={[{ value: "add", label: "Give points" }, { value: "subtract", label: "Take points away" }]} value={direction} onChange={(e) => setDirection(e.target.value as "add" | "subtract")} />
        <Input label="Points" type="number" min="1" required value={points} onChange={(e) => setPoints(e.target.value)} />
        <Textarea label="Why" required value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}
