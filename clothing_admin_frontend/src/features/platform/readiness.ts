import type { ShopDetail } from "@/types/platform";

export interface Step {
  key: "owner" | "products" | "courier" | "website";
  title: string;
  note: string;
  done: boolean;
}

type Shop = Pick<ShopDetail, "owners" | "products" | "couriers" | "sites">;

/** The four things a new shop needs, in the order they are usually done. */
export function readiness({ owners, products, couriers, sites }: Shop): Step[] {
  const owner = owners.some((o) => o.has_password);
  const on = couriers.filter((c) => c.is_active);
  const courier = on.find((c) => c.pickup_address);
  const site = sites.find((s) => s.is_active && s.last_seen_at);
  return [
    {
      key: "owner",
      title: "The owner can sign in",
      done: owner,
      note: owner ? "They chose their password." : owners.length ? "They have not chosen a password yet. You can send a new link below." : "Nobody owns this shop yet.",
    },
    { key: "products", title: "Products are in", done: products > 0, note: products ? `${products} so far.` : "Not one yet." },
    {
      key: "courier",
      title: "A courier collects",
      done: Boolean(courier),
      note: courier ? `${courier.name}, at ${courier.pickup_address}.` : on.length ? `${on[0].name} is on, but nobody said where the rider collects.` : "Switch one on below, and say where the rider collects.",
    },
    {
      key: "website",
      title: "The website is connected",
      done: Boolean(site),
      note: site ? site.domain : sites.length ? `${sites[0].domain} has never asked us for anything.` : "The shop has none yet.",
    },
  ];
}
