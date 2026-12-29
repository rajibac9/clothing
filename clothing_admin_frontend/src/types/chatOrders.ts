/** Orders typed in from a chat or a call: apps/storefront/chat_views.py in the backend. */
export interface DeliveryBranch {
  name: string;
  label: string;
  town: string;
  fee: string | number | null;
  /** [name], or [name, latitude, longitude] */
  areas: [string, ...number[]][];
}
export interface DeliveryDistrict {
  name: string;
  eta: string;
  branches: DeliveryBranch[];
}
export interface ChatOrderForm {
  warehouse: string;
  areas: DeliveryDistrict[];
  sources: { value: string; label: string }[];
  payment_methods: { id: string; name: string }[];
}
export interface PhoneLookup {
  customer: { name: string; email: string; blocked: boolean } | null;
  address: { district: string; branch: string; area: string; municipality: string; tole: string; landmark: string } | null;
  counts: { orders: number; returned: number; cancelled: number };
  recent: { id: string; number: string; at: string; status: string; source: string; total: string }[];
}
export interface NewChatOrder {
  request_key: string;
  source: string;
  name: string;
  phone: string;
  /** None: they collect it from the shop. */
  address: { branch: string; area: string; municipality: string; tole: string; landmark: string } | null;
  lines: { product_id?: string; variant_id?: string; quantity: number; unit_price?: string }[];
  delivery_fee: string | null;
  discount: string;
  paid_amount: string;
  paid_with: string | null;
  paid_reference: string;
  note: string;
}
export interface ChatOrderMade {
  id: string;
  order_number: string;
  total_amount: string;
}
