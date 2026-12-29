/** The platform's own pages: apps/platform_admin in the backend. */
import type { ShopCourier } from "./shipping";

export type ShopStatus = "trial" | "active" | "suspended" | "inactive";

export interface ShopOwner {
  email: string;
  name: string;
  phone: string;
  last_login: string | null;
  /** False until they open the link in their first email. */
  has_password: boolean;
}

export interface ShopRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  status: ShopStatus;
  created_at: string;
  owners: ShopOwner[];
  sites: { domain: string; is_active: boolean; last_seen_at: string | null }[];
  waiting_orders: number;
  online_orders: number;
  last_order_at: string | null;
  /** The last 30 days. */
  sales: string;
}

export interface ShopDetail extends ShopRow {
  products: number;
  team: number;
  pays_by_qr: boolean;
  couriers_live: boolean;
  couriers: ShopCourier[];
  /** After something was emailed to an owner: whether it went out. */
  told?: boolean;
}

export interface NewOwner {
  email: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
}

export interface PlatformEvent {
  id: number;
  kind: "opened" | "created" | "activated" | "paused" | "owner" | "invited" | "courier";
  what: string;
  who: string;
  shop: string;
  shop_name: string;
  note: string;
  at: string;
}

interface Named {
  shop: string;
  shop_name: string;
}

export interface PlatformOverview {
  shops: Partial<Record<ShopStatus, number>>;
  new_shops: number;
  sales: { amount: string; orders: number; before: string; days: { day: string; amount: string; orders: number }[] };
  best: (Named & { amount: string })[];
  money: { with_couriers: string; parcels: number; since: string | null; to_pay: string };
  todo: {
    orders_waiting: (Named & { count: number; since: string })[];
    parcels_unsure: (Named & { count: number; since: string })[];
    shops_to_pay: (Named & { amount: string; since: string })[];
    quiet_sites: (Named & { domain: string; since: string | null })[];
    owners_away: (Named & { email: string; since: string | null })[];
  };
  events: PlatformEvent[];
}
