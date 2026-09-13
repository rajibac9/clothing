export interface ProductImage {
  id: number;
  image_url: string;
  alt_text: string;
  sort_order: number;
  is_primary: boolean;
}

export interface ProductAttributeValue {
  attribute_code: string;
  attribute_name: string;
  data_type: string;
  value: unknown;
}

export type ProductStatus = "draft" | "active" | "archived";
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
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  parent_id: string | null;
  is_active: boolean;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  description: string;
  is_active: boolean;
}

export interface Unit {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
}
