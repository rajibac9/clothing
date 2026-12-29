export interface Branch {
  id: string;
  name: string;
  code: string;
  description: string;
  phone: string;
  email: string;
  address_line_1: string;
  address_line_2: string;
  city: string;
  state_province: string;
  postal_code: string;
  country?: string;
  is_active?: boolean;
  is_default?: boolean;
}

export interface BranchInput {
  name?: string;
  description?: string;
  phone?: string;
  email?: string;
  address_line_1?: string;
  address_line_2?: string;
  city?: string;
  state_province?: string;
  postal_code?: string;
  country?: string;
  is_default?: boolean;
  is_active?: boolean;
}

export interface Warehouse {
  id: string;
  branch_id: string | null;
  name: string;
  code: string;
  warehouse_type: string;
  description: string;
  address_line_1: string;
  address_line_2: string;
  city: string;
  state_province: string;
  postal_code: string;
  country: string;
  is_active: boolean;
  is_default: boolean;
}

export interface WarehouseInput {
  name?: string;
  branch_id?: string | null;
  warehouse_type?: string;
  description?: string;
  address_line_1?: string;
  address_line_2?: string;
  city?: string;
  state_province?: string;
  postal_code?: string;
  country?: string;
  is_default?: boolean;
  is_active?: boolean;
}
