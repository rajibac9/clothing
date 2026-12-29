/** The riders' cash: apps/shipping/services/cash.py in the backend. */
import type { CourierCode, ShipmentState } from "./shipping";

export interface CashParcel {
  id: string;
  shop_name: string;
  order_number: string;
  sales_order_id: string;
  recipient_name: string;
  courier_name: string;
  courier_order_id: string;
  reference: string;
  state: ShipmentState;
  delivered_at: string | null;
  cash_due: string;
  fee_expected: string;
}

/** Where the missing money went: still owed, lost by them, or paid to the shop directly. */
export type Shortfall = "" | "owed" | "lost" | "direct";

export interface NewStatement {
  courier: CourierCode;
  reference: string;
  paid_on: string;
  note: string;
  lines: { shipment: string; received: string; fee: string; shortfall: Shortfall }[];
}

export interface StatementLine {
  id: number;
  shop_name: string;
  order_number: string;
  sales_order_id: string;
  courier_order_id: string;
  statement: string;
  paid_on: string;
  received: string;
  fee: string;
  short: string;
  shortfall: Shortfall;
  shortfall_words: string;
  /** The shopper paid the rider and the shop: this goes back to them. */
  paid_twice: string;
  payout_reference: string | null;
}

export interface Statement {
  id: string;
  courier: CourierCode;
  courier_name: string;
  reference: string;
  paid_on: string;
  note: string;
  received: string;
  fees: string;
  created_at: string;
  lines?: StatementLine[];
}

export interface Payout {
  id: string;
  shop_name: string;
  amount: string;
  paid_on: string;
  reference: string;
}

export interface ShopDue {
  shop: string;
  shop_name: string;
  parcels: number;
  since: string;
  received: string;
  fees: string;
  amount: string;
}

export interface ShopCash {
  on_the_way: { amount: string; parcels: number };
  with_courier: { amount: string; parcels: number; since: string | null };
  to_be_paid_out: { amount: string; parcels: number };
  payouts: Payout[];
}
