/**
 * Cost-sensitive fields (list_price/unit_price/discount_amount/
 * tax_amount/subtotal/total_amount/...) are stripped server-side for a
 * caller without `sales.order_cost.view` (SalesOrderSerializer's own
 * `to_representation`) -- optional here for that reason, never assumed
 * present.
 */
export interface SalesOrderLine {
  id: number;
  product_id: string | null;
  product_name?: string;
  variant_id: string | null;
  /** "M / Navy" */
  options?: string;
  image_url?: string | null;
  sku_snapshot: string;
  barcode_snapshot: string;
  quantity: string;
  fulfilled_quantity: string;
  remaining_quantity: string;
  is_fully_fulfilled: boolean;
  list_price?: string;
  unit_price?: string;
  is_price_overridden?: boolean;
  price_override_reason?: string;
  discount_amount?: string;
  tax_amount?: string;
  line_subtotal?: string;
  line_total?: string;
  notes: string;
}

export interface SalesOrder {
  id: string;
  order_number: string;
  customer_id: string | null;
  customer_name_snapshot: string;
  customer_email_snapshot: string;
  customer_phone_snapshot: string;
  billing_address_snapshot: string;
  shipping_address_snapshot: string;
  warehouse_id: string;
  warehouse_name: string;
  branch_id: string | null;
  branch_name: string | null;
  status: string;
  is_editable: boolean;
  /** Where the customer ordered; "" when nobody said. */
  source: string;
  source_label: string;
  order_date: string;
  currency: string;
  subtotal?: string;
  discount_amount?: string;
  tax_amount?: string;
  shipping_amount?: string;
  other_charges?: string;
  total_amount: string;
  balance_due?: string;
  applied_coupon_code?: string;
  customer_reference: string;
  notes: string;
  internal_notes?: string;
  created_by_email: string | null;
  lines: SalesOrderLine[];
  confirmed_at: string | null;
  cancelled_at: string | null;
  fulfilled_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SalesOrderLineInput {
  product_id?: string;
  variant_id?: string;
  quantity: string;
  unit_price?: string;
  price_override_reason?: string;
  discount_amount?: string;
  tax_amount?: string;
  notes?: string;
}

export interface SalesOrderCreateInput {
  customer_id?: string | null;
  warehouse_id: string;
  branch_id?: string | null;
  order_date?: string;
  currency: string;
  discount_amount?: string;
  tax_amount?: string;
  shipping_amount?: string;
  other_charges?: string;
  customer_reference?: string;
  /** One of the places staff can say: the website and the till set their own. */
  source?: string;
  notes?: string;
  internal_notes?: string;
  applied_coupon_code?: string;
  lines?: SalesOrderLineInput[];
}

export type SalesOrderUpdateInput = Partial<Omit<SalesOrderCreateInput, "lines">>;

export interface SalesFulfillmentLine {
  id: number;
  sales_order_line_id: number;
  product_id: string | null;
  product_name: string;
  options?: string;
  image_url?: string | null;
  variant_id: string | null;
  quantity: string;
  unit_code: string | null;
  notes: string;
  created_at: string;
}

export interface SalesFulfillment {
  id: string;
  sales_order_id: string;
  order_number: string;
  warehouse_id: string;
  warehouse_name: string;
  fulfillment_number: string;
  status: string;
  notes: string;
  lines: SalesFulfillmentLine[];
  fulfilled_by_email: string | null;
  fulfilled_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SalesFulfillmentLineInput {
  sales_order_line_id: number;
  quantity: string;
  notes?: string;
}

export interface SalesFulfillmentCreateInput {
  sales_order_id: string;
  warehouse_id?: string;
  notes?: string;
  lines: SalesFulfillmentLineInput[];
}
