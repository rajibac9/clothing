/** Cost fields stripped server-side without `purchasing.purchase_order_cost.view`
 * (PurchaseOrderSerializer's own to_representation) -- optional here for
 * that reason. */
export interface PurchaseOrderLine {
  id: number;
  product_id: string | null;
  product_name: string;
  options?: string;
  image_url?: string | null;
  variant_id: string | null;
  supplier_product_id: string | null;
  description: string;
  supplier_sku: string;
  quantity: string;
  received_quantity: string;
  remaining_quantity: string;
  is_fully_received: boolean;
  unit_cost?: string;
  discount_amount?: string;
  tax_amount?: string;
  line_subtotal?: string;
  line_total?: string;
  expected_delivery_date: string | null;
  notes: string;
}

export interface PurchaseOrder {
  id: string;
  po_number: string;
  supplier_id: string;
  supplier_name: string;
  warehouse_id: string;
  warehouse_name: string;
  status: string;
  is_editable: boolean;
  order_date: string;
  expected_delivery_date: string | null;
  supplier_reference: string;
  currency?: string;
  subtotal?: string;
  discount_amount?: string;
  tax_amount?: string;
  shipping_amount?: string;
  other_charges?: string;
  total_amount: string;
  notes: string;
  internal_notes?: string;
  created_by_email: string | null;
  lines: PurchaseOrderLine[];
  submitted_at: string | null;
  approved_at: string | null;
  sent_at: string | null;
  cancelled_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PurchaseOrderLineInput {
  product_id?: string;
  variant_id?: string;
  supplier_product_id?: string | null;
  description?: string;
  quantity: string;
  unit_cost?: string;
  discount_amount?: string;
  tax_amount?: string;
  expected_delivery_date?: string | null;
  notes?: string;
}

export interface PurchaseOrderCreateInput {
  supplier_id: string;
  warehouse_id: string;
  order_date?: string;
  expected_delivery_date?: string | null;
  supplier_reference?: string;
  currency?: string;
  notes?: string;
  internal_notes?: string;
  lines?: PurchaseOrderLineInput[];
}

export type PurchaseOrderUpdateInput = Partial<Omit<PurchaseOrderCreateInput, "supplier_id" | "lines">>;

export interface GoodsReceiptLine {
  id: number;
  purchase_order_line_id: number;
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

export interface GoodsReceipt {
  id: string;
  purchase_order_id: string;
  po_number: string;
  warehouse_id: string;
  warehouse_name: string;
  receipt_number: string;
  status: string;
  receipt_date: string;
  supplier_delivery_note: string;
  received_by_email: string | null;
  notes: string;
  lines: GoodsReceiptLine[];
  posted_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface GoodsReceiptLineInput {
  purchase_order_line_id: number;
  quantity: string;
  notes?: string;
}

export interface GoodsReceiptCreateInput {
  purchase_order_id: string;
  warehouse_id?: string;
  receipt_date?: string;
  supplier_delivery_note?: string;
  notes?: string;
  lines: GoodsReceiptLineInput[];
}
