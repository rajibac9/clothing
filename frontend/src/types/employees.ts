export interface Employee {
  id: string;
  employee_number: string;
  display_name: string;
  full_name: string;
  email: string;
  phone: string;
  department_name: string | null;
  position_name: string | null;
  branch_name: string | null;
  employment_type: string;
  employment_status: string;
  is_active: boolean;
}
