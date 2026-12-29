import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { warehousesApi } from "@/api/services/org";
import { posApi } from "@/api/services/pos";
import { useTenant } from "@/app/providers/TenantProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { friendlyErrorMessage } from "@/utils/apiError";

/** The till's own code: "Front counter" -> "FRONT-COUNTER". */
export const registerCode = (name: string) =>
  name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 20) || "TILL";

/** A shop with one branch and one warehouse only has to name the till. */
export function NewRegisterForm({ onCreated }: { onCreated: (id: string) => void }) {
  const queryClient = useQueryClient();
  const { branches } = useTenant();
  const { data: warehouses } = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list({ page_size: 100 }) });
  const [name, setName] = useState("Front counter");
  const [branch, setBranch] = useState("");
  const [warehouse, setWarehouse] = useState("");
  const rooms = warehouses?.results ?? [];
  const branchId = branch || branches[0]?.id || "";
  const warehouseId = warehouse || (rooms.find((w) => w.is_default) ?? rooms[0])?.id || "";

  const create = useMutation({
    mutationFn: () => posApi.createRegister({ name: name.trim(), code: registerCode(name), branch_id: branchId, warehouse_id: warehouseId }),
    onSuccess: async (register) => {
      await queryClient.invalidateQueries({ queryKey: ["pos-registers"] });
      onCreated(register.id);
    },
  });

  return (
    <Card>
      <CardHeader title="Add your till" description="Every sale at the counter belongs to one, so that its cash can be counted." />
      <CardBody>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          {create.isError && <Alert variant="danger">{friendlyErrorMessage(create.error)}</Alert>}
          <Input label="Name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
          <Select label="Branch" required value={branchId} onChange={(e) => setBranch(e.target.value)} options={branches.map((b) => ({ value: b.id, label: b.name }))} />
          <Select
            label="Sells from"
            required
            hint="Pieces sold here leave this warehouse."
            value={warehouseId}
            onChange={(e) => setWarehouse(e.target.value)}
            options={rooms.map((w) => ({ value: w.id, label: w.name }))}
          />
          <Button type="submit" disabled={!name.trim() || !branchId || !warehouseId} loading={create.isPending}>
            Add the till
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
