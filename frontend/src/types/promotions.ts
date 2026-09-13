export interface Promotion {
  id: string;
  name: string;
  code: string;
  promotion_type: string;
  status: string;
  percentage: string | null;
  fixed_amount: string | null;
  usage_limit: number | null;
  usage_count: number;
  start_at: string | null;
  end_at: string | null;
}

export interface LoyaltyAccount {
  id: string;
  customer_name: string;
  program_name: string;
  account_number: string;
  status: string;
  current_tier_name: string | null;
  points_balance: string;
  lifetime_points_earned: string;
}
