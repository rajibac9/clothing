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

export interface Supplier {
  id: string;
  name: string;
  code: string;
  supplier_type: string;
  legal_name: string;
  email: string;
  phone: string;
  website: string;
  status?: string;
  product_count?: number;
}
