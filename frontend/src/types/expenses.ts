export interface ExpenseAttachment {
  id: number;
  file_url: string;
  file_name: string;
  file_type: string;
  file_size: number | null;
  description: string;
  uploaded_by_email: string | null;
  created_at: string;
}

export interface ExpenseAttachmentInput {
  file_url: string;
  file_name?: string;
  description?: string;
}

export interface Expense {
  id: string;
  business_id: string;
  expense_number: string;
  status: string;
  is_editable: boolean;
  category_id: string;
  category_name: string;
  payee_id: string | null;
  payee_name: string | null;
  supplier_id: string | null;
  supplier_name: string | null;
  branch_id: string | null;
  branch_name: string | null;
  warehouse_id: string | null;
  warehouse_name: string | null;
  employee_id: string | null;
  employee_email: string | null;
  expense_date: string;
  description: string;
  reference_number: string;
  currency: string;
  subtotal: string;
  tax_rate: string | null;
  tax_amount: string;
  total_amount: string;
  payment_method_id: string | null;
  payment_method_name: string | null;
  payment_reference: string;
  notes: string;
  internal_notes: string;
  attachments: ExpenseAttachment[];
  created_by_email: string | null;
  submitted_by_email: string | null;
  approved_by_email: string | null;
  rejected_by_email: string | null;
  paid_by_email: string | null;
  cancelled_by_email: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  rejection_reason: string;
  paid_at: string | null;
  cancelled_at: string | null;
  created_at: string;
}

export interface ExpenseInput {
  category_id?: string;
  payee_id?: string | null;
  supplier_id?: string | null;
  branch_id?: string | null;
  warehouse_id?: string | null;
  employee_id?: string | null;
  payment_method_id?: string | null;
  expense_date?: string;
  description?: string;
  reference_number?: string;
  currency?: string;
  subtotal?: string;
  tax_rate?: string | null;
  tax_amount?: string;
  payment_reference?: string;
  notes?: string;
  internal_notes?: string;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  code: string;
  description: string;
  parent_id: string | null;
  parent_name: string | null;
  is_active: boolean;
  sort_order: number;
}

export interface ExpenseCategoryInput {
  name?: string;
  code?: string;
  description?: string;
  parent_id?: string | null;
  sort_order?: number;
}

export interface ExpensePayee {
  id: string;
  name: string;
  payee_type: string;
  email: string;
  phone: string;
  tax_number: string;
  address: string;
  notes: string;
  is_active: boolean;
}

export interface ExpensePayeeInput {
  name?: string;
  payee_type?: string;
  email?: string;
  phone?: string;
  tax_number?: string;
  address?: string;
  notes?: string;
}

export interface RecurringExpenseTemplate {
  id: string;
  category_id: string;
  category_name: string;
  payee_id: string | null;
  payee_name: string | null;
  branch_id: string | null;
  warehouse_id: string | null;
  payment_method_id: string | null;
  description: string;
  currency: string;
  subtotal: string;
  tax_amount: string;
  frequency: string;
  start_date: string;
  end_date: string | null;
  next_run_date: string;
  is_active: boolean;
  notes: string;
}

export interface RecurringExpenseTemplateInput {
  category_id?: string;
  payee_id?: string | null;
  branch_id?: string | null;
  warehouse_id?: string | null;
  payment_method_id?: string | null;
  description?: string;
  currency?: string;
  subtotal?: string;
  tax_amount?: string;
  frequency?: string;
  start_date?: string;
  end_date?: string | null;
  notes?: string;
}
