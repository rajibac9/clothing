export interface PurchaseOrder {
  id: string;
  po_number: string;
  supplier_name: string;
  warehouse_name: string;
  status: string;
  is_editable: boolean;
  order_date: string;
  expected_delivery_date: string | null;
  currency: string;
  subtotal: string;
  total_amount: string;
  created_at: string;
}
