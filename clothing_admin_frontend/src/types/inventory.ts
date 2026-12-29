export interface InventoryVariantAttribute {
  attribute_code: string;
  attribute_name: string;
  option_code: string;
  option_value: string;
}

export interface InventoryBalance {
  id: string;
  warehouse_id: string;
  warehouse_name: string;
  branch_id?: string | null;
  branch_name?: string | null;
  product_id: string;
  variant_id: string | null;
  sku: string;
  barcode: string;
  product_name: string;
  product_base_name?: string;
  category_name?: string | null;
  brand_name?: string | null;
  variant_attributes?: InventoryVariantAttribute[];
  options?: string;
  image_url?: string | null;
  unit_code: string | null;
  on_hand_quantity: string;
  reserved_quantity: string;
  available_quantity: string;
  reorder_level: string;
  reorder_quantity: string;
  allow_negative_stock: boolean;
  is_active: boolean;
  is_low_stock: boolean;
}

export interface StockMovement {
  id: string;
  warehouse_id: string;
  warehouse_name: string;
  sku: string;
  unit_code: string | null;
  movement_type: string;
  quantity: string;
  reference_type: string;
  reference_id: string;
  reason: string;
  notes: string;
  performed_by_email: string | null;
  created_at: string;
}

export interface StockTransferLine {
  id: number;
  product_name?: string;
  product_base_name?: string;
  sku?: string;
  options?: string;
  image_url?: string | null;
  quantity: string;
}

export interface StockTransfer {
  id: string;
  source_warehouse_id: string;
  source_warehouse_name: string;
  destination_warehouse_id: string;
  destination_warehouse_name: string;
  status: string;
  reference: string;
  notes: string;
  lines: StockTransferLine[];
  requested_by_email: string | null;
  approved_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
}

export interface StockCommandInput {
  warehouse_id: string;
  product_id?: string;
  variant_id?: string;
  quantity: string;
  notes?: string;
  reason?: string;
}
