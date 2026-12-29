export interface ReturnReason {
  id: string;
  name: string;
  description: string;
  is_active: boolean;
}

export interface SalesReturnLine {
  id: number;
  sales_order_line_id: number;
  product_name: string;
  sku: string;
  options?: string;
  image_url?: string | null;
  reason_id: string;
  reason_name: string;
  quantity: string;
  is_restockable: boolean;
  condition_notes: string;
  refund_amount: string;
}

export interface SalesReturn {
  id: string;
  sales_order_id: string;
  sales_order_number: string;
  warehouse_id: string;
  warehouse_name: string;
  return_number: string;
  status: string;
  is_editable: boolean;
  total_refund_amount: string;
  rejection_reason: string;
  notes: string;
  lines: SalesReturnLine[];
  requested_by_email: string | null;
  approved_by_email: string | null;
  received_by_email: string | null;
  rejected_by_email: string | null;
  cancelled_by_email: string | null;
  requested_at: string | null;
  approved_at: string | null;
  received_at: string | null;
  completed_at: string | null;
  rejected_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SalesReturnLineInput {
  sales_order_line_id: number;
  reason_id: string;
  quantity: string;
  is_restockable?: boolean;
  condition_notes?: string;
}

export interface SalesReturnCreateInput {
  sales_order_id: string;
  warehouse_id?: string;
  notes?: string;
  lines?: SalesReturnLineInput[];
}
