/** The website side of the ERP: apps/storefront in the backend. */

import type { ShipmentState } from "./shipping";

export type OnlineOrderStage = "unpaid" | "received" | "accepted" | "sent" | "cancelled" | "expired";

export interface OnlineOrder {
  id: string;
  order_number: string;
  sales_order_id: string;
  sales_order_status: string;
  stage: OnlineOrderStage;
  store: string | null;
  customer_name: string;
  email: string;
  phone: string;
  shipping_address: {
    recipient_name?: string;
    province?: string;
    district?: string;
    municipality?: string;
    ward?: number | null;
    tole?: string;
    landmark?: string;
    /** What the shopper chose from Pick & Drop's own list, and their pin on the map. */
    area?: string;
    branch?: string;
    latitude?: string | null;
    longitude?: string | null;
  };
  zone_code: string;
  zone_label: string;
  payment_method: "cod" | "advance" | "fonepay" | "esewa";
  /** All of it is recorded as paid. */
  paid: boolean;
  /** What had to be paid by QR first: nothing, the delivery fee, or all of it. */
  pay_now: string;
  paid_now_at: string | null;
  paid_so_far: string;
  /** Money in an order that was cancelled: it goes back to the shopper. */
  to_return: string;
  note: string;
  lines: { name: string; sku: string; quantity: number; total: string }[];
  subtotal: string;
  shipping_amount: string;
  total_amount: string;
  vat_included: string | null;
  hold_expires_at: string;
  accepted_at: string | null;
  expired_at: string | null;
  created_at: string;
  /** The parcel it goes in, unless the courier refused it or it was cancelled. */
  parcel: { state: ShipmentState; courier_name: string; courier_status: string } | null;
}

export type Day = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";
export type Week = Record<Day, [string, string][]>;

export interface DeliveryZone {
  code: string;
  label: string;
  label_ne?: string | null;
  short?: string | null;
  fee: string;
  eta: string;
  cod: boolean;
  /** None: everywhere no other area names. */
  districts: string[];
  /** Where Pick & Drop asks more than the fee, the shopper pays that instead. */
  by_area: boolean;
}

export interface Colours {
  ground: string;
  ink: string;
  stone: string;
  earth: string;
}

/** What the owner can change. A section never filled in is null. */
export interface WebsiteChoices {
  archetype: string | null;
  story: string | null;
  tokens: Colours | null;
  brand_name_ne: string | null;
  since: { ad: number; bs: number } | null;
  colophon: string | null;
  hero_piece: string | null;
  contact: { whatsapp: string; viber?: string | null; order_channel?: "whatsapp" | "viber" } | null;
  delivery: { zones: DeliveryZone[] } | null;
  /** `advance`: a cash order pays its delivery fee by QR first. */
  payments: { online: boolean; advance: "none" | "delivery" } | null;
  policy: { return_days: number; complaints_phone?: string | null } | null;
  locations: Record<string, { frontage?: string; landmark?: string | null }> | null;
  hours: Record<string, Week> | null;
  closures: Record<string, { date: string; label: string }[]> | null;
  commerce: { warehouse_id: string | null } | null;
  legal: { docscp_no?: string | null } | null;
}

export interface WebsiteSettings extends WebsiteChoices {
  branches: { code: string; name: string; street: string; city: string }[];
  warehouses: { id: string; name: string; is_default: boolean }[];
  pieces: { slug: string; name: string }[];
  hidden: { slug: string; reason: string }[];
  problems: { section: string; message: string }[];
  /** Every district the courier reaches. */
  districts: string[];
  /** The server has this shop's Fonepay merchant account. */
  fonepay_ready: boolean;
}

export interface ShopRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: string;
  created_at: string;
  sites: { domain: string; is_active: boolean; last_seen_at: string | null }[];
  waiting_orders: number;
  online_orders: number;
  last_order_at: string | null;
}
