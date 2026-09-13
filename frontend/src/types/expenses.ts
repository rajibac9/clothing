export interface Expense {
  id: string;
  expense_number: string;
  status: string;
  category_name: string;
  payee_name: string | null;
  branch_name: string | null;
  expense_date: string;
  description: string;
  currency: string;
  subtotal: string;
  total_amount?: string;
}
