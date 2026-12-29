export type ImageRole = "photo" | "front" | "back" | "detail" | "shadow";

export interface ProductImage {
  id: number;
  image_url: string;
  alt_text: string;
  sort_order: number;
  is_primary: boolean;
  /** What the website uses it for; a cutout is shown on the rail or the stand. */
  role: ImageRole;
}

export interface ProductAttributeValue {
  attribute_code: string;
  attribute_name: string;
  data_type: string;
  value: unknown;
}

export type ProductStatus = "draft" | "active" | "inactive" | "archived";
export type ProductType = "physical" | "service" | "digital";

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  barcode: string;
  short_description: string;
  description: string;
  category_id: string | null;
  brand_id: string | null;
  unit_id: string | null;
  product_type: ProductType;
  cost_price?: string;
  selling_price: string;
  compare_at_price: string | null;
  tax_inclusive: boolean;
  status: ProductStatus;
  has_variants: boolean;
  metadata: Record<string, unknown>;
  primary_image: ProductImage | null;
  images: ProductImage[];
  attributes: ProductAttributeValue[];
  created_at: string;
  updated_at: string;
}

export interface ProductCreateInput {
  name: string;
  sku: string;
  barcode?: string;
  short_description?: string;
  description?: string;
  category_id?: string | null;
  brand_id?: string | null;
  unit_id?: string | null;
  product_type?: ProductType;
  cost_price?: string;
  selling_price?: string;
  compare_at_price?: string | null;
  tax_inclusive?: boolean;
  status?: "draft" | "active";
  attributes?: { attribute_code: string; value: unknown }[];
  /** Replaced whole: send everything that should stay. */
  metadata?: Record<string, unknown>;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  parent_id: string | null;
  image?: string;
  sort_order?: number;
  is_active: boolean;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  description: string;
  logo?: string;
  website?: string;
  is_active: boolean;
}

export interface Unit {
  id: string;
  name: string;
  code: string;
  symbol?: string;
  decimal_precision?: number;
  is_system?: boolean;
  is_custom?: boolean;
  is_active: boolean;
}

export interface AttributeOption {
  id: string;
  attribute_id: string;
  attribute_code: string;
  value: string;
  code: string;
  sort_order: number;
  is_active: boolean;
}

export interface AttributeDefinition {
  id: string;
  name: string;
  code: string;
  data_type: "text" | "number" | "boolean" | "date" | "choice";
  unit_label: string;
  choices: string[];
  options: AttributeOption[];
  is_required: boolean;
  is_filterable: boolean;
  is_variant_attribute: boolean;
  is_active: boolean;
}

export interface VariantAttributeValue {
  attribute_code: string;
  attribute_name: string;
  option_code: string;
  option_value: string;
}

export interface VariantWarehouseStock {
  balance_id: string;
  warehouse_id: string;
  warehouse_name: string;
  branch_id: string | null;
  branch_name: string | null;
  on_hand_quantity: string;
  reserved_quantity: string;
  available_quantity: string;
  reorder_level: string;
  is_low_stock: boolean;
}

export interface ProductVariant {
  id: string;
  product_id: string;
  sku: string;
  barcode: string;
  display_name: string;
  status: "draft" | "active" | "inactive" | "archived";
  is_effectively_active: boolean;
  cost_price?: string | null;
  selling_price: string | null;
  compare_at_price: string | null;
  effective_cost_price?: string;
  effective_selling_price: string;
  effective_compare_at_price: string | null;
  attributes: VariantAttributeValue[];
  primary_image?: ProductImage | null;
  images?: ProductImage[];
  on_hand_quantity?: string;
  reserved_quantity?: string;
  available_quantity?: string;
  reorder_level?: string;
  is_low_stock?: boolean;
  is_out_of_stock?: boolean;
  warehouses?: VariantWarehouseStock[];
}

export interface MatrixAxisOption {
  id: string;
  code: string;
  value: string;
  sort_order: number;
}

export interface MatrixAxis {
  id: string;
  code: string;
  name: string;
  options: MatrixAxisOption[];
}

export interface ProductVariantMatrix {
  product_id: string;
  product_name: string;
  product_sku: string;
  has_variants: boolean;
  axes: MatrixAxis[];
  row_axis: MatrixAxis | null;
  col_axis: MatrixAxis | null;
  cells: Record<string, ProductVariant>;
  variants: ProductVariant[];
  totals: {
    total_variants: number;
    active_variants: number;
    total_on_hand: string;
    total_reserved: string;
    total_available: string;
    low_stock_variants: number;
    out_of_stock_variants: number;
  };
}

export interface BulkVariantPreviewAttribute {
  attribute_id: string;
  attribute_code: string;
  attribute_name: string;
  option_id: string;
  option_code: string;
  option_value: string;
}

export interface BulkVariantPreviewItem {
  combination_signature: string;
  label: string;
  attributes: BulkVariantPreviewAttribute[];
  sku: string;
  barcode: string;
  cost_price: string;
  selling_price: string;
  compare_at_price: string | null;
  already_exists: boolean;
  existing_variant_id: string | null;
}

export interface BulkVariantPreviewResponse {
  product_id: string;
  product_name: string;
  total_combinations: number;
  new_combinations: number;
  existing_combinations: number;
  items: BulkVariantPreviewItem[];
}

export interface BulkVariantCreateItemInput {
  sku?: string;
  barcode?: string;
  cost_price?: string | null;
  selling_price?: string | null;
  compare_at_price?: string | null;
  status?: "draft" | "active" | "inactive";
  opening_stock?: string | null;
  reorder_level?: string | null;
  attributes: { attribute_code: string; option_code: string }[];
}

export interface BarcodeLabelPreviewItem {
  variant_id: string | null;
  product_id: string;
  store_name: string;
  product_name: string;
  variant_label: string;
  variant_short: string;
  sku: string;
  barcode: string;
  selling_price: string;
  price_display: string;
  quantity: number;
}
