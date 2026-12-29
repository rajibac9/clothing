import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { platformApi } from "@/api/services/platform";
import { couriersApi } from "@/api/services/shipping";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/ToastProvider";
import type { ShopDetail } from "@/types/platform";
import type { ShopCourier } from "@/types/shipping";
import { friendlyErrorMessage } from "@/utils/apiError";

/** The courier accounts are the platform's own, and riders pay the cash into them: so only we decide who sends with them. */
export function ShopCouriers({ shop }: { shop: ShopDetail }) {
  return (
    <Card>
      <CardHeader title="Couriers" description="Riders pay the cash they collect into your account, so only you can switch these on." />
      {!shop.couriers_live && (
        <CardBody className="pt-1 pb-4">
          <Alert variant="info">Real deliveries are switched off on this server: nothing is booked and no rider is called.</Alert>
        </CardBody>
      )}
      <div className="divide-y divide-slate-100 border-t border-slate-100">
        {shop.couriers.map((c) => (
          <Courier key={c.courier} shop={shop.id} courier={c} />
        ))}
      </div>
    </Card>
  );
}

function Courier({ shop, courier: c }: { shop: string; courier: ShopCourier }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [address, setAddress] = useState(c.pickup_address);
  const { data: addresses, error } = useQuery({
    queryKey: ["courier-addresses", c.courier],
    queryFn: () => couriersApi.addresses(c.courier),
    enabled: c.lists_addresses && c.configured,
  });
  const save = useMutation({
    mutationFn: (changes: { is_active?: boolean; pickup_address?: string }) => platformApi.changeCourier(shop, c.courier, changes),
    onSuccess: (row) => {
      queryClient.setQueryData<ShopDetail>(["platform-shop", shop], (old) => old && { ...old, couriers: old.couriers.map((o) => (o.courier === row.courier ? row : o)) });
      void queryClient.invalidateQueries({ queryKey: ["platform-events", shop] });
      push({ variant: "success", title: "Saved" });
    },
    onError: (err) => push({ variant: "error", title: "Not saved", description: friendlyErrorMessage(err) }),
  });

  if (!c.configured) {
    return (
      <CardBody>
        <p className="text-sm font-medium text-slate-900">{c.name}</p>
        <p className="text-[13px] text-slate-500">No account key for them on this server yet.</p>
      </CardBody>
    );
  }
  return (
    <CardBody className="flex flex-col gap-3">
      <Switch
        label={c.name}
        description={c.is_active && !c.pickup_address ? "On, but nobody has said where the rider collects." : c.is_active ? "This shop sends with them." : "Off for this shop."}
        checked={c.is_active}
        disabled={save.isPending}
        onChange={(is_active) => save.mutate({ is_active })}
      />
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ pickup_address: address.trim() });
        }}
      >
        <div className="min-w-52 flex-1">
          {c.lists_addresses ? (
            <Select
              label={`Where ${c.name} collects`}
              placeholder={addresses ? "Choose this shop's address" : error ? "Their list did not load" : "Asking them…"}
              options={[...new Set([...(address ? [address] : []), ...(addresses ?? [])])].map((a) => ({ value: a, label: a }))}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          ) : (
            <Input label={`Where ${c.name} collects`} maxLength={200} placeholder="Shop name, street, landmark" value={address} onChange={(e) => setAddress(e.target.value)} />
          )}
        </div>
        <Button type="submit" variant="outline" disabled={address.trim() === c.pickup_address} loading={save.isPending && save.variables?.pickup_address !== undefined}>
          Save
        </Button>
      </form>
      {c.lists_addresses && (
        <p className="text-[13px] text-slate-500">{error ? friendlyErrorMessage(error) : `These are the addresses saved in your ${c.name} account. Add a new one on their website.`}</p>
      )}
    </CardBody>
  );
}
