export interface EmployeeAddress {
  id: number;
  address_type: string;
  label: string;
  address_line_1: string;
  address_line_2: string;
  city: string;
  state_province: string;
  postal_code: string;
  country: string;
  is_primary: boolean;
  is_active: boolean;
}

export interface EmployeeAddressInput {
  address_type?: string;
  label?: string;
  address_line_1?: string;
  address_line_2?: string;
  city?: string;
  state_province?: string;
  postal_code?: string;
  country?: string;
  is_primary?: boolean;
}

export interface EmergencyContact {
  id: number;
  name: string;
  relationship: string;
  phone: string;
  alternate_phone: string;
  email: string;
  address: string;
  is_primary: boolean;
  is_active: boolean;
}

export interface EmergencyContactInput {
  name: string;
  relationship?: string;
  phone?: string;
  alternate_phone?: string;
  email?: string;
  address?: string;
  is_primary?: boolean;
}

export interface EmployeeDocument {
  id: number;
  document_type: string;
  title: string;
  file_url: string;
  file_name: string;
  file_type: string;
  file_size: number | null;
  expiry_date: string | null;
  notes: string;
  uploaded_by_email: string | null;
  created_at: string;
}

export interface EmployeeDocumentInput {
  document_type?: string;
  title?: string;
  file_url: string;
  file_name?: string;
  expiry_date?: string | null;
  notes?: string;
}

/** The DETAIL shape (EmployeeDetailSerializer) -- nests addresses/
 * emergency_contacts/documents. LIST rows (EmployeeListSerializer) omit
 * date_of_birth/notes, so both are optional here. */
export interface Employee {
  id: string;
  business_id: string;
  employee_number: string;
  user_id: string | null;
  user_email: string | null;
  first_name: string;
  middle_name: string;
  last_name: string;
  display_name: string;
  full_name: string;
  gender: string;
  date_of_birth?: string | null;
  email: string;
  phone: string;
  mobile_phone: string;
  profile_photo: string;
  department_id: string | null;
  department_name: string | null;
  position_id: string | null;
  position_name: string | null;
  manager_id: string | null;
  manager_name: string | null;
  branch_id: string | null;
  branch_name: string | null;
  warehouse_id: string | null;
  warehouse_name: string | null;
  employment_type: string;
  employment_status: string;
  is_active: boolean;
  hire_date: string;
  probation_end_date: string | null;
  termination_date: string | null;
  termination_reason: string;
  notes?: string;
  addresses?: EmployeeAddress[];
  emergency_contacts?: EmergencyContact[];
  documents?: EmployeeDocument[];
  created_at: string;
}

export interface EmployeeInput {
  first_name?: string;
  middle_name?: string;
  last_name?: string;
  display_name?: string;
  gender?: string;
  date_of_birth?: string | null;
  email?: string;
  phone?: string;
  mobile_phone?: string;
  department_id?: string | null;
  position_id?: string | null;
  manager_id?: string | null;
  branch_id?: string | null;
  warehouse_id?: string | null;
  employment_type?: string;
  hire_date?: string;
  probation_end_date?: string | null;
  notes?: string;
}

export interface EmployeeCompensationProfile {
  id: number;
  base_salary: string;
  currency: string;
  effective_from: string;
  effective_to: string | null;
  is_active: boolean;
  notes: string;
}

export interface EmployeeCompensationInput {
  base_salary: string;
  currency: string;
  effective_from: string;
  notes?: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description: string;
  parent_id: string | null;
  parent_name: string | null;
  manager_id: string | null;
  manager_name: string | null;
  is_active: boolean;
}

export interface DepartmentInput {
  name?: string;
  code?: string;
  description?: string;
  parent_id?: string | null;
  manager_id?: string | null;
}

export interface JobPosition {
  id: string;
  name: string;
  code: string;
  description: string;
  level: number | null;
  department_id: string | null;
  department_name: string | null;
  is_active: boolean;
}

export interface JobPositionInput {
  name?: string;
  code?: string;
  description?: string;
  level?: number | null;
  department_id?: string | null;
}
