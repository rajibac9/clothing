import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { posApi } from "@/api/services/pos";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import { friendlyErrorMessage } from "@/utils/apiError";

export function OpenRegisterPanel() {
  const queryClient = useQueryClient();
  const [registerId, setRegisterId] = useState("");
  const [openingCash, setOpeningCash] = useState("0");

  const { data: registers, isLoading } = useQuery({ queryKey: ["pos-registers"], queryFn: posApi.listRegisters });

  const mutation = useMutation({
    mutationFn: () => posApi.openSession({ register_id: registerId, opening_cash: openingCash }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["pos-sessions"] }),
  });

  if (!isLoading && (!registers || registers.length === 0)) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState
          title="No registers set up"
          description="Ask your administrator to set up a POS register for this branch before you can start selling."
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-full max-w-sm flex-col justify-center gap-4">
      <Card>
        <CardHeader title="Open Register" description="Start your shift by opening a register with a starting cash amount." />
        <CardBody className="flex flex-col gap-4">
          {mutation.isError && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}
          <Select
            label="Register"
            required
            placeholder="Select a register"
            value={registerId}
            onChange={(e) => setRegisterId(e.target.value)}
            options={(registers ?? []).map((r) => ({ value: r.id, label: `${r.name} -- ${r.branch_name}` }))}
          />
          <Input
            label="Opening Cash"
            type="number"
            min="0"
            step="0.01"
            required
            value={openingCash}
            onChange={(e) => setOpeningCash(e.target.value)}
          />
          <Button disabled={!registerId} loading={mutation.isPending} onClick={() => mutation.mutate()}>
            Open Register
          </Button>
        </CardBody>
      </Card>
    </div>
  );
}
