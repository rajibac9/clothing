import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShoppingCart } from "lucide-react";
import { useState } from "react";

import { posApi } from "@/api/services/pos";
import { PageHeader } from "@/components/layout/PageHeader";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/Field";
import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";
import { friendlyErrorMessage } from "@/utils/apiError";

import { NewRegisterForm } from "./NewRegisterForm";

export function OpenRegisterPanel() {
  const queryClient = useQueryClient();
  const { can } = useCan();
  const [chosen, setChosen] = useState("");
  const [adding, setAdding] = useState(false);
  const [openingCash, setOpeningCash] = useState("0");

  const { data: registers, isLoading, error } = useQuery({ queryKey: ["pos-registers"], queryFn: posApi.listRegisters });
  const registerId = chosen || (registers?.length === 1 ? registers[0].id : "");

  const mutation = useMutation({
    mutationFn: () => posApi.openSession({ register_id: registerId, opening_cash: openingCash }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["pos-sessions"] }),
  });

  if (isLoading) return <FullPageSpinner />;
  if (error) return <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;

  const none = !registers?.length;
  const mayAdd = can(PERMISSIONS.posRegister.create);
  if (none && !mayAdd) {
    return <EmptyState icon={ShoppingCart} title="There is no till yet" description="Ask the owner or a manager to add one here. Then you can start selling." />;
  }

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-4 pt-[3vh]">
      <PageHeader title="Point of Sale" />
      {none || adding ? (
        <NewRegisterForm
          onCreated={(id) => {
            setChosen(id);
            setAdding(false);
          }}
        />
      ) : (
        <Card>
          <CardHeader title="Start your shift" description="Count the cash in the drawer first. It is compared when you close." />
          <CardBody>
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                mutation.mutate();
              }}
            >
              {mutation.isError && <Alert variant="danger">{friendlyErrorMessage(mutation.error)}</Alert>}
              <Select
                label="Till"
                required
                placeholder="Choose a till"
                value={registerId}
                onChange={(e) => setChosen(e.target.value)}
                options={registers!.map((r) => ({ value: r.id, label: `${r.name}, ${r.branch_name}` }))}
              />
              <Input label="Cash in the drawer" type="number" min="0" step="0.01" required value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} />
              <Button type="submit" disabled={!registerId} loading={mutation.isPending}>
                Open the till
              </Button>
            </form>
          </CardBody>
        </Card>
      )}
      {!none && mayAdd && (
        <Button variant="ghost" onClick={() => setAdding((a) => !a)}>
          {adding ? "Back to my tills" : "Add another till"}
        </Button>
      )}
    </div>
  );
}
