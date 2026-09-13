export interface Account {
  id: string;
  code: string;
  name: string;
  account_type: string;
  normal_balance: string;
  parent_name: string | null;
  is_active: boolean;
  allow_posting: boolean;
}
