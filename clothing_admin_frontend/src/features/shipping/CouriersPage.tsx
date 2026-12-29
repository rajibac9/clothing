import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { couriersApi } from "@/api/services/shipping";
import { useTenant } from "@/app/providers/TenantProvider";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";
import type { ShopCourier } from "@/types/shipping";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatRelative } from "@/utils/format";
import { BranchField } from "./BranchField";

const KEY = ["couriers"];

/** Which couriers this shop sends with, and where their riders collect. */
export function CouriersPage() {
  const { data, error } = useQuery({ queryKey: KEY, queryFn: couriersApi.list });
  if (error) return <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;
  if (!data) return <FullPageSpinner />;
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <PageHeader title="Couriers" description="Who takes your parcels, and where they collect them. Send an order from the order itself." />
      {!data.live && <Alert variant="info">Real deliveries are switched off on this server: nothing is booked and no rider is called.</Alert>}
      {data.couriers.map((c) => (
        <CourierCard key={c.courier} courier={c} live={data.live} />
      ))}
    </div>
  );
}

function CourierCard({ courier: c, live }: { courier: ShopCourier; live: boolean }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const isPlatformAdmin = useTenant().role === "superadmin";
  const [address, setAddress] = useState(c.pickup_address);
  const [source, setSource] = useState(c.source_branch);
  const [calling, setCalling] = useState(false);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: KEY });
  const save = useMutation({
    mutationFn: (changes: Parameters<typeof couriersApi.update>[1]) => couriersApi.update(c.courier, changes),
    onSuccess: (saved, changes) => {
      // as the server keeps it: a branch in the courier's own spelling
      if (changes.pickup_address !== undefined) setAddress(saved.pickup_address);
      if (changes.source_branch !== undefined) setSource(saved.source_branch);
      push({ variant: "success", title: "Saved" });
    },
    onError: (err) => push({ variant: "error", title: "Not saved", description: friendlyErrorMessage(err) }),
    onSettled: refresh,
  });
  const pickup = useMutation({
    mutationFn: () => couriersApi.askPickup(c.courier),
    onSuccess: (said) => push({ variant: "success", title: said }),
    onError: (err) => push({ variant: "error", title: "No pickup was asked for", description: friendlyErrorMessage(err) }),
    onSettled: () => {
      setCalling(false);
      refresh();
    },
  });
  const { data: addresses, error: addressError } = useQuery({
    queryKey: ["courier-addresses", c.courier],
    queryFn: () => couriersApi.addresses(c.courier),
    enabled: c.lists_addresses && c.configured && isPlatformAdmin,
  });
  const ready = c.configured && c.is_active;
  const changed = address !== c.pickup_address || source !== c.source_branch;

  return (
    <Card>
      <CardHeader title={c.name} action={<Badge status={ready ? "success" : "neutral"}>{ready ? "In use" : c.configured ? "Off" : "Not connected"}</Badge>} />
      <CardBody className="flex flex-col gap-4">
        {!c.configured && <p className="text-sm text-slate-600">The platform has no account key for {c.name} on this server yet.</p>}
        {isPlatformAdmin ? (
          <Switch
            label="This shop sends with them"
            description="Riders pay the cash they collect into the platform's account."
            checked={c.is_active}
            disabled={save.isPending}
            onChange={(v) => save.mutate({ is_active: v })}
          />
        ) : (
          !c.is_active && c.configured && <p className="text-sm text-slate-600">Ask the platform admin to switch {c.name} on for your shop.</p>
        )}
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ pickup_address: address.trim(), source_branch: source });
          }}
        >
          {!c.lists_addresses ? (
            <Input
              label="Where the rider collects"
              maxLength={200}
              value={address}
              disabled={!can(PERMISSIONS.setting.update)}
              placeholder="Shop name, street, landmark"
              onChange={(e) => setAddress(e.target.value)}
            />
          ) : !isPlatformAdmin ? (
            <p className="text-sm text-slate-600">
              {c.pickup_address ? <>The rider collects at <strong className="text-slate-900">{c.pickup_address}</strong>.</> : "The platform admin still has to choose where the rider collects."}
            </p>
          ) : addressError ? (
            <Alert variant="warning" title={`${c.name} did not give its pickup addresses`}>
              {friendlyErrorMessage(addressError)}
            </Alert>
          ) : (
            c.configured && (
              <Select
                label="Where the rider collects"
                placeholder={addresses ? "Choose this shop's address" : "Asking them…"}
                hint={`These are the addresses saved in the ${c.name} account. Add a new one on their website.`}
                options={[...new Set([...(address ? [address] : []), ...(addresses ?? [])])].map((a) => ({ value: a, label: a }))}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            )
          )}
          {c.needs_source_branch && c.configured && <BranchField courier={c.courier} value={source} onChange={setSource} label="The branch your parcels start from" />}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!changed || !can(PERMISSIONS.setting.update)} loading={save.isPending}>
              Save
            </Button>
            {ready && can(PERMISSIONS.fulfillment.post) && (
              <Button type="button" variant="outline" disabled={!live || changed || !c.pickup_address} onClick={() => setCalling(true)}>
                Ask for a pickup
              </Button>
            )}
            {c.pickup_asked_at && <span className="text-sm text-slate-500">Last asked {formatRelative(c.pickup_asked_at)}</span>}
          </div>
        </form>
      </CardBody>
      <ConfirmDialog
        open={calling}
        title={`Ask ${c.name} to come?`}
        description={`A rider comes to ${c.pickup_address}. Have the parcels packed.`}
        confirmLabel="Ask them to come"
        destructive={false}
        loading={pickup.isPending}
        onConfirm={() => pickup.mutate()}
        onCancel={() => setCalling(false)}
      />
    </Card>
  );
}
