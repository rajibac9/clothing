export interface POSRegister {
  id: string;
  name: string;
  code: string;
  branch_name: string;
  warehouse_id: string;
  warehouse_name: string;
  is_active: boolean;
}

export interface POSSession {
  id: string;
  register_id: string;
  register_name: string;
  cashier_email: string;
  status: string;
  is_open: boolean;
  opening_cash: string;
  opened_at: string;
}

export interface POSProductLookup {
  product_id: string;
  variant_id: string | null;
  product_name: string;
  display_name: string;
  /** "M / Navy"; empty for a piece without sizes or colours. */
  options: string;
  sku: string;
  barcode: string;
  unit_price: string;
  unit_code: string | null;
  is_active: boolean;
  on_hand_quantity: string;
  available_quantity: string;
  image_url: string | null;
}

export interface POSCartItem {
  id: number;
  product_id: string;
  product_name: string;
  display_name: string;
  variant_id: string | null;
  quantity: string;
  unit_price_override: string | null;
  effective_unit_price: string;
  is_price_overridden: boolean;
  discount_amount: string;
}

export interface POSCart {
  id: string;
  session_id: string;
  customer_id: string | null;
  customer_name: string | null;
  status: string;
  is_editable: boolean;
  tender_type: string | null;
  items: POSCartItem[];
  totals: { subtotal: string; total: string };
  sales_order_id: string | null;
  order_number: string | null;
}
