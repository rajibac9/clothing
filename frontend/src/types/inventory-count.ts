export interface StockCount {
  id: string;
  warehouse_id: string;
  warehouse_name: string;
  status: string;
  notes: string;
  lines: { id: number }[];
  created_by_email: string | null;
  finalized_at: string | null;
  created_at: string;
}
