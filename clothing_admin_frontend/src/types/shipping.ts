/** Parcels and couriers: apps/shipping in the backend. */

export type CourierCode = "pickndrop" | "ncm";
export type ShipmentState = "booking" | "unsure" | "booked" | "moving" | "delivered" | "returned" | "cancelled" | "failed";

export interface Shipment {
  id: string;
  courier: CourierCode;
  courier_name: string;
  state: ShipmentState;
  reference: string;
  branch: string;
  recipient: { name: string; phone: string; area: string; landmark: string };
  contents: string;
  weight_kg: string;
  express: boolean;
  instruction: string;
  cod_amount: string;
  courier_order_id: string;
  tracking_url: string;
  charge: string | null;
  /** The courier's own words. */
  courier_status: string;
  problem: string;
  handed_over_at: string | null;
  delivered_at: string | null;
  created_at: string;
  /** We can cancel it with them from here; else staff do that themselves. */
  cancels: boolean;
  /** After a lost answer, we can look for it there by our reference. */
  finds: boolean;
}

export interface BranchSuggestion {
  name: string;
  why: string;
  /** One branch clearly fits best. */
  sure: boolean;
  usual_fee: string | number | null;
}

export interface ShipmentOptions {
  /** False on every server but the live one: nothing can be booked. */
  live: boolean;
  problem: string | null;
  cod_amount: string;
  charged_to_shopper: string;
  name: string;
  phone: string;
  area: string;
  landmark: string;
  /** Where the shopper put the pin. */
  pin: { latitude: string; longitude: string } | null;
  /** What the note for the rider starts with. */
  instruction: string;
  couriers: { courier: CourierCode; name: string; express: boolean; suggestions: BranchSuggestion[] }[];
}

export interface NewShipment {
  sales_order: string;
  courier: CourierCode;
  branch: string;
  name: string;
  phone: string;
  area: string;
  landmark: string;
  weight_kg: string;
  express: boolean;
  instruction: string;
}

export interface CourierBranch {
  name: string;
  district: string;
  usual_fee: string | number | null;
}

export interface ShopCourier {
  courier: CourierCode;
  name: string;
  /** The platform has an account with them. */
  configured: boolean;
  is_active: boolean;
  pickup_address: string;
  source_branch: string;
  needs_source_branch: boolean;
  /** The pickup address is one of theirs, chosen by the platform admin. */
  lists_addresses: boolean;
  pickup_asked_at: string | null;
}
