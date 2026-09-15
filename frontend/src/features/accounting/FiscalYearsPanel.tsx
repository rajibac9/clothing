import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";

import { fiscalYearsApi } from "@/api/services/accounting";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function FiscalYearsPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [closingId, setClosingId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ["fiscal-years"], queryFn: () => fiscalYearsApi.list({ page_size: 50, ordering: "-start_date" }) });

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
    <Card>
      <CardBody className="flex flex-col gap-3">
        <div className="flex justify-end">
          <Can code={PERMISSIONS.accountingAccount.view}>
            <Button size="sm" onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Fiscal Year</Button>
          </Can>
        </div>
        {isLoading ? (
          <TableSkeleton cols={4} />
        ) : !data?.results.length ? (
          <p className="py-6 text-center text-sm text-slate-500">No fiscal years yet.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {data.results.map((fy) => (
              <div key={fy.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-slate-900">
                    {fy.name} {fy.is_current && <Badge status="info">Current</Badge>}
                  </p>
                  <div className="flex items-center gap-2">
                    <Badge status={statusVariant(fy.status)}>{fy.status}</Badge>
                    {fy.status !== "closed" && (
                      <Can code={PERMISSIONS.accountingAccount.view}>
                        <Button size="sm" variant="outline" onClick={() => setClosingId(fy.id)}>Close</Button>
                      </Can>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-500">{formatDate(fy.start_date)} – {formatDate(fy.end_date)} · {fy.periods.length} periods</p>
              </div>
            ))}
          </div>
        )}
      </CardBody>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Fiscal Year"
        footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!name || !startDate || !endDate} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}
      >
        <div className="flex flex-col gap-4">
          <Input label="Name" required placeholder="e.g. FY 2026" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Start Date" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <Input label="End Date" type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
      </Modal>

      <ConfirmDialog
        open={!!closingId}
        title="Close this fiscal year?"
        description="Closing prevents any further journal entries from posting into it. This cannot be undone."
        confirmLabel="Close Fiscal Year"
        loading={close.isPending}
        onCancel={() => setClosingId(null)}
        onConfirm={() => closingId && close.mutate(closingId)}
      />
    </Card>
  );
}
