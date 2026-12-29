import type { PlatformOverview } from "@/types/platform";
import { formatMoney, formatRelative } from "@/utils/format";

export interface Job {
  key: string;
  n: number;
  /** Written after the number. */
  what: string;
  why: string;
  /** A shopper or a shop is waiting on it. */
  urgent?: boolean;
  shops: { key: string; name: string; to: string; note: string }[];
}

const total = (rows: { count: number }[]) => rows.reduce((n, r) => n + r.count, 0);
const page = (shop: string) => `/platform/shops/${shop}`;

/** What the platform's people have to look at, most pressing first. */
export function jobsOf(todo: PlatformOverview["todo"]): Job[] {
  const late = total(todo.orders_waiting);
  const unsure = total(todo.parcels_unsure);
  const pay = todo.shops_to_pay.length;
  const quiet = todo.quiet_sites.length;
  const away = todo.owners_away.length;
  const jobs: Job[] = [
    {
      key: "late",
      n: late,
      what: late === 1 ? "website order nobody has called about" : "website orders nobody has called about",
      why: "They came in more than 3 hours ago. After a day the pieces go back on sale.",
      urgent: true,
      shops: todo.orders_waiting.map((s) => ({ key: s.shop, name: s.shop_name, to: page(s.shop), note: `${s.count} waiting, the oldest came ${formatRelative(s.since)}` })),
    },
    {
      key: "unsure",
      n: unsure,
      what: unsure === 1 ? "parcel we are not sure was booked" : "parcels we are not sure were booked",
      why: "The courier's answer got lost. Open the shop and check it on the order.",
      urgent: true,
      shops: todo.parcels_unsure.map((s) => ({ key: s.shop, name: s.shop_name, to: page(s.shop), note: `${s.count}, since ${formatRelative(s.since)}` })),
    },
    {
      key: "pay",
      n: pay,
      what: pay === 1 ? "shop to pay" : "shops to pay",
      why: "Their couriers' cash is in your account.",
      urgent: true,
      shops: todo.shops_to_pay.map((s) => ({ key: s.shop, name: s.shop_name, to: "/platform/courier-money", note: formatMoney(s.amount) })),
    },
    {
      key: "quiet",
      n: quiet,
      what: quiet === 1 ? "website is silent" : "websites are silent",
      why: "A working website asks us for something every few hours.",
      shops: todo.quiet_sites.map((s) => ({ key: s.domain, name: s.shop_name, to: page(s.shop), note: s.since ? `${s.domain}, last heard ${formatRelative(s.since)}` : `${s.domain}, never connected` })),
    },
    {
      key: "away",
      n: away,
      what: away === 1 ? "owner has never signed in" : "owners have never signed in",
      why: "Call them, or send a new link from the shop's page.",
      shops: todo.owners_away.map((s) => ({ key: `${s.shop} ${s.email}`, name: s.shop_name, to: page(s.shop), note: s.email })),
    },
  ];
  return jobs.filter((j) => j.n > 0);
}
