export interface Account {
  id: string;
  code: string;
  name: string;
  account_type: string;
  normal_balance: string;
  parent_id: string | null;
  parent_name: string | null;
  description: string;
  is_system: boolean;
  is_active: boolean;
  allow_posting: boolean;
}

export interface AccountInput {
  code?: string;
  name?: string;
  account_type?: string;
  parent_id?: string | null;
  description?: string;
  allow_posting?: boolean;
}

export interface JournalEntryLine {
  id: number;
  account_id: string;
  account_code: string;
  account_name: string;
  description: string;
  debit: string;
  credit: string;
  currency: string;
  reference: string;
  customer_id: string | null;
  supplier_id: string | null;
  branch_id: string | null;
  warehouse_id: string | null;
}

export interface JournalEntryLineInput {
  account_id: string;
  debit?: string;
  credit?: string;
  description?: string;
  reference?: string;
  branch_id?: string;
  warehouse_id?: string;
}

export interface JournalEntry {
  id: string;
  journal_number: string;
  entry_date: string;
  fiscal_year_id: string;
  accounting_period_id: number;
  accounting_period_name: string;
  reference: string;
  description: string;
  status: string;
  is_editable: boolean;
  source_type: string;
  source_id: string | null;
  reverses_id: string | null;
  lines: JournalEntryLine[];
  total_debit: string;
  total_credit: string;
  posted_by_email: string | null;
  posted_at: string | null;
  created_by_email: string | null;
  created_at: string;
}

export interface JournalEntryCreateInput {
  entry_date: string;
  description?: string;
  reference?: string;
  lines?: JournalEntryLineInput[];
}

export interface AccountingPeriod {
  id: number;
  name: string;
  period_number: number;
  start_date: string;
  end_date: string;
  status: string;
  closed_at: string | null;
}

export interface FiscalYear {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  status: string;
  is_current: boolean;
  periods: AccountingPeriod[];
  closed_at: string | null;
}

export interface FiscalYearInput {
  name: string;
  start_date: string;
  end_date: string;
  is_current?: boolean;
}

export interface GeneralLedgerLine {
  journal_entry_id: string;
  journal_number: string;
  entry_date: string;
  description: string;
  debit: string;
  credit: string;
  running_balance: string;
}

export interface GeneralLedgerReport {
  account_code: string;
  account_name: string;
  opening_balance: string;
  closing_balance: string;
  total_debit: string;
  total_credit: string;
  lines: GeneralLedgerLine[];
}

export interface TrialBalanceRow {
  account_code: string;
  account_name: string;
  debit_total: string;
  credit_total: string;
  debit_balance: string;
  credit_balance: string;
}

export interface TrialBalanceReport {
  as_of_date: string | null;
  rows: TrialBalanceRow[];
  total_debit_balance: string;
  total_credit_balance: string;
  is_balanced: boolean;
}

export interface PLAccountRow {
  account_code: string;
  account_name: string;
  amount: string;
}

export interface ProfitAndLossReport {
  date_from: string;
  date_to: string;
  revenue_rows: PLAccountRow[];
  total_revenue: string;
  cogs_amount: string;
  gross_profit: string;
  expense_rows: PLAccountRow[];
  total_operating_expenses: string;
  net_profit: string;
}

export interface BalanceSheetReport {
  as_of_date: string | null;
  asset_rows: PLAccountRow[];
  total_assets: string;
  liability_rows: PLAccountRow[];
  total_liabilities: string;
  equity_rows: PLAccountRow[];
  current_year_earnings: string;
  total_equity: string;
  is_balanced: boolean;
}
