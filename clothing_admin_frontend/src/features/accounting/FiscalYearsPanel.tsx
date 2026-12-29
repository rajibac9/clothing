import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarRange, Plus } from "lucide-react";
import { useState } from "react";

import { fiscalYearsApi } from "@/api/services/accounting";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/patterns/Panel";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate } from "@/utils/format";

export function FiscalYearsPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [closingId, setClosingId] = useState<string | null>(null);

  const { data } = useQuery({ queryKey: ["fiscal-years"], queryFn: () => fiscalYearsApi.list({ page_size: 50, ordering: "-start_date" }) });

  const create = useMutation({
    mutationFn: () => fiscalYearsApi.create({ name, start_date: startDate, end_date: endDate }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["fiscal-years"] });
      push({ variant: "success", title: "Fiscal year created" });
      setModalOpen(false);
      setName("");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create fiscal year", description: friendlyErrorMessage(err) }),
  });

  const close = useMutation({
    mutationFn: (id: string) => fiscalYearsApi.close(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["fiscal-years"] });
      push({ variant: "success", title: "Fiscal year closed" });
      setClosingId(null);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't close fiscal year", description: friendlyErrorMessage(err) }),
  });

  return (
    <>
      <Panel
        title="Years"
        action={
          <Can code={PERMISSIONS.accountingAccount.view}>
          <Button onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> Add year</Button>
        </Can>
        }
        icon={CalendarRange}
        rows={data?.results}
        empty={{ title: "No year yet", description: "Your business year runs from Shrawan to Ashadh. Add it, and the books can be closed at its end." }}
      >
          <div className="divide-y divide-slate-100">
            {data?.results.map((fy) => (
              <div key={fy.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-slate-900">
                    {fy.name} {fy.is_current && <Badge status="info">Current</Badge>}
                  </p>
                  <div className="flex items-center gap-2">
                    <StatusBadge value={fy.status} />
                    {fy.status !== "closed" && (
                      <Can code={PERMISSIONS.accountingAccount.view}>
                        <Button size="sm" variant="outline" onClick={() => setClosingId(fy.id)}>Close</Button>
                      </Can>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-[13px] text-slate-500">{formatDate(fy.start_date)} – {formatDate(fy.end_date)} · {fy.periods.length} months</p>
              </div>
            ))}
          </div>
      </Panel>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New year"
        footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!name || !startDate || !endDate} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}
      >
        <div className="flex flex-col gap-4">
          <Input label="Name" required placeholder="2083/84" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="First day" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Input label="Last day" type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
      </Modal>

      <ConfirmDialog
        open={!!closingId}
        title="Close this year?"
        description="Nothing can be written into it any more. This cannot be undone."
        confirmLabel="Close the year"
        loading={close.isPending}
        onCancel={() => setClosingId(null)}
        onConfirm={() => closingId && close.mutate(closingId)}
      />
    </>
  );
}
