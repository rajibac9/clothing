/** The lean shape returned by list (CustomerListSerializer) -- always
 * this subset regardless of permission; the fuller detail shape below
 * additionally gates a sensitive-PII bundle behind customers.notes.view. */
export interface Customer {
  id: string;
  customer_number: string;
  display_name: string;
  customer_type: string;
  first_name: string;
  middle_name?: string;
  last_name: string;
  company_name: string;
  email: string;
  phone: string;
  mobile_phone: string;
  customer_group_id: string | null;
  customer_group_name: string | null;
  status: string;
  preferred_contact_method?: string;
  date_of_birth?: string | null;
  tax_number?: string;
  registration_number?: string;
  notes?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at?: string;
}

export interface CustomerInput {
  customer_type?: string;
  first_name?: string;
  middle_name?: string;
  last_name?: string;
  company_name?: string;
  email?: string;
  phone?: string;
  mobile_phone?: string;
  date_of_birth?: string | null;
  tax_number?: string;
  registration_number?: string;
  customer_group_id?: string | null;
  preferred_contact_method?: string;
  notes?: string;
}

export interface CustomerAddress {
  id: number;
  customer_id: string;
  address_type: string;
  label: string;
  recipient_name: string;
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

export interface CustomerAddressInput {
  address_type?: string;
  label?: string;
  recipient_name?: string;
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

export interface CustomerGroup {
  id: string;
  name: string;
  code: string;
  description: string;
  is_active: boolean;
}

export interface DuplicateCheckInput {
  email?: string;
  phone?: string;
  mobile_phone?: string;
  first_name?: string;
  last_name?: string;
  company_name?: string;
  exclude_customer_id?: string;
}

/** Matches come back as the same lean shape a list row uses
 * (CustomerDuplicateCheckView reuses CustomerListSerializer) -- never a
 * bespoke "candidate" shape with its own match-reason field. */
export type DuplicateCandidate = Customer;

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
  product_name: string;
  options: string;
  image_url: string | null;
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
