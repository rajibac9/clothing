export interface SalesOrderLine {
  id: number;
  product_name?: string;
  quantity: string;
  unit_price: string;
  line_total: string;
}

export interface SalesOrder {
  id: string;
  order_number: string;
  customer_name_snapshot: string;
  warehouse_name: string;
  branch_name: string | null;
  status: string;
  order_date: string;
  currency: string;
  subtotal: string;
  discount_amount?: string;
  tax_amount?: string;
  total_amount: string;
  balance_due?: string;
  is_editable: boolean;
  lines: SalesOrderLine[];
  created_at: string;
}
