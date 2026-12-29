export interface LoyaltyProgram {
  id: string;
  name: string;
  code: string;
  description: string;
  is_active: boolean;
  points_name: string;
  currency: string;
  points_per_currency_unit: string;
  redemption_value_per_point: string;
  minimum_points_to_redeem: number;
  maximum_redemption_percent: string | null;
  points_expiry_enabled: boolean;
  points_expiry_days: number | null;
}

export interface LoyaltyProgramInput {
  name?: string;
  code?: string;
  description?: string;
  points_name?: string;
  currency?: string;
  points_per_currency_unit?: string;
  redemption_value_per_point?: string;
  minimum_points_to_redeem?: number;
  maximum_redemption_percent?: string | null;
  points_expiry_enabled?: boolean;
  points_expiry_days?: number | null;
}

export interface LoyaltyTier {
  id: string;
  program_id: string;
  name: string;
  code: string;
  description: string;
  minimum_lifetime_points: number;
  points_multiplier: string;
  sort_order: number;
  is_active: boolean;
}

export interface LoyaltyTierInput {
  program_id?: string;
  name?: string;
  code?: string;
  description?: string;
  minimum_lifetime_points?: number;
  points_multiplier?: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface LoyaltyAccount {
  id: string;
  customer_id: string;
  customer_name: string;
  program_id: string;
  program_name: string;
  account_number: string;
  status: string;
  current_tier_id: string | null;
  current_tier_name: string | null;
  points_balance: number;
  lifetime_points_earned: number;
  lifetime_points_redeemed: number;
  joined_at: string;
  last_activity_at: string | null;
}

export interface LoyaltyPointTransaction {
  id: string;
  account_id: string;
  transaction_type: string;
  points: number;
  balance_after: number;
  reason: string;
  is_bonus: boolean;
  created_at: string;
}

/** GET /customers/{id}/loyalty/ -- a safe minimal summary, never the raw
 * ledger. Discriminate on `enrolled`. */
export type CustomerLoyaltySummary =
  | { enrolled: false; program_id?: string; program_name?: string; reason?: string }
  | ({ enrolled: true } & LoyaltyAccount);

export interface ValidateRedemptionResult {
  valid: boolean;
  points: number;
  redemption_value: string;
  currency: string;
}
