export interface Customer {
  id: string;
  customer_number: string;
  display_name: string;
  customer_type: string;
  first_name: string;
  last_name: string;
  company_name: string;
  email: string;
  phone: string;
  mobile_phone: string;
  customer_group_id: string | null;
  customer_group_name: string | null;
  status: string;
}

export interface SupplierContact {
  id: number;
  supplier_id: string;
  first_name: string;
  last_name: string;
  job_title: string;
  department: string;
  email: string;
  phone: string;
  mobile: string;
  notes: string;
  is_primary: boolean;
  is_active: boolean;
}

export interface SupplierAddress {
  id: number;
  supplier_id: string;
  address_type: string;
  label: string;
  address_line_1: string;
  address_line_2: string;
  city: string;
  state_province: string;
  postal_code: string;
  country: string;
  phone: string;
  is_primary: boolean;
  is_active: boolean;
}

export interface Supplier {
  id: string;
  name: string;
  code: string;
  supplier_type: string;
  legal_name: string;
  registration_number: string;
  tax_number: string;
  email: string;
  phone: string;
  website: string;
  description: string;
  currency: string;
  payment_terms: string;
  is_preferred: boolean;
  notes: string;
  status?: string;
  product_count?: number;
  contacts?: SupplierContact[];
  addresses?: SupplierAddress[];
}

export interface SupplierInput {
  name?: string;
  code?: string;
  supplier_type?: string;
  legal_name?: string;
  registration_number?: string;
  tax_number?: string;
  email?: string;
  phone?: string;
  website?: string;
  description?: string;
  currency?: string;
  payment_terms?: string;
  is_preferred?: boolean;
  notes?: string;
}

export interface SupplierContactInput {
  first_name?: string;
  last_name?: string;
  job_title?: string;
  department?: string;
  email?: string;
  phone?: string;
  mobile?: string;
  notes?: string;
  is_primary?: boolean;
  is_active?: boolean;
}

export interface SupplierAddressInput {
  address_type?: string;
  label?: string;
  address_line_1?: string;
  address_line_2?: string;
  city?: string;
  state_province?: string;
  postal_code?: string;
  country?: string;
  phone?: string;
  is_primary?: boolean;
  is_active?: boolean;
}

export interface SupplierProduct {
  id: string;
  supplier_id: string;
  supplier_name: string;
  product_id: string;
  variant_id: string | null;
  supplier_sku: string;
  supplier_barcode: string;
  unit_cost?: string;
  currency?: string;
  effective_currency?: string;
  minimum_order_quantity: string | null;
  order_multiple: string | null;
  lead_time_days: number | null;
  is_preferred: boolean;
  is_active: boolean;
  notes: string;
}

export interface SupplierProductInput {
  supplier_id: string;
  product_id?: string;
  variant_id?: string;
  supplier_sku?: string;
  supplier_barcode?: string;
  unit_cost?: string | null;
  currency?: string;
  minimum_order_quantity?: string | null;
  order_multiple?: string | null;
  lead_time_days?: number | null;
  is_preferred?: boolean;
  is_active?: boolean;
  notes?: string;
}
