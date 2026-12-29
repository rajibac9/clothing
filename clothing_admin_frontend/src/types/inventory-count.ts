export interface StockCountLine {
  id: number;
  product_id: string;
  variant_id: string | null;
  sku: string;
  product_name: string;
  product_base_name?: string;
  options?: string;
  image_url?: string | null;
  /** Nothing until somebody counted it. */
  counted_quantity: string | null;
  /** What the books said, known once the count is finished. */
  expected_quantity: string | null;
  difference: string | null;
}

export interface StockCount {
  id: string;
  warehouse_id: string;
  warehouse_name: string;
  status: string;
  notes: string;
  lines: StockCountLine[];
  created_by_email: string | null;
  finalized_at: string | null;
  created_at: string;
}

export type CountItem = { product_id: string } | { variant_id: string };
