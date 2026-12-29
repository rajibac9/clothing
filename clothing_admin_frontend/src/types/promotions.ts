/**
 * `status` is the COMPUTED value (draft/scheduled/active/paused/expired/
 * archived -- scheduled/expired are date-derived, never written);
 * `stored_status` is the raw DB column, only ever draft/active/paused/
 * archived (PromotionStatus.stored_statuses()) -- lifecycle BUTTONS gate
 * on `stored_status`, the badge displays `status`.
 */
export interface Promotion {
  id: string;
  name: string;
  code: string;
  description: string;
  promotion_type: string;
  status: string;
  stored_status: string;
  priority: number;
  stacking_policy: string;
  application_level: string;
  target_scope: string;
  customer_scope: string;
  branch_scope: string;
  channel_scope: string;
  percentage: string | null;
  fixed_amount: string | null;
  maximum_discount_amount: string | null;
  minimum_order_amount: string;
  minimum_quantity: string;
  currency: string;
  usage_limit: number | null;
  usage_limit_per_customer: number | null;
  usage_count: number;
  start_at: string;
  end_at: string | null;
  created_at: string;
}

/** Only PERCENTAGE_DISCOUNT/FIXED_AMOUNT_DISCOUNT are reliably supported
 * today (apps.promotions.services.promotions.create_promotion's own
 * explicit rejection of every other PromotionType value) -- the only two
 * offered here. Specific product/customer/branch targeting (the
 * SPECIFIC_* scope options and their own nested target endpoints) is
 * deliberately not wired into this form; every promotion this UI creates
 * uses the ALL_* scope defaults, matching what the backend actually
 * exercises reliably today. */
export interface PromotionCreateInput {
  name: string;
  code?: string;
  description?: string;
  promotion_type: "percentage_discount" | "fixed_amount_discount";
  priority?: number;
  stacking_policy?: string;
  percentage?: string | null;
  fixed_amount?: string | null;
  maximum_discount_amount?: string | null;
  minimum_order_amount?: string;
  currency: string;
  usage_limit?: number | null;
  usage_limit_per_customer?: number | null;
  start_at: string;
  end_at?: string | null;
}

export interface CouponCode {
  id: string;
  promotion_id: string;
  promotion_name: string;
  code: string;
  usage_limit: number | null;
  usage_limit_per_customer: number | null;
  usage_count: number;
  starts_at: string | null;
  expires_at: string | null;
  is_active: boolean;
}

export interface CouponCodeInput {
  promotion_id: string;
  code: string;
  usage_limit?: number | null;
  usage_limit_per_customer?: number | null;
  starts_at?: string | null;
  expires_at?: string | null;
}

export interface PromotionUsage {
  id: string;
  promotion_id: string;
  promotion_name_snapshot: string;
  promotion_code_snapshot: string;
  coupon_code: string | null;
  customer_id: string | null;
  sales_order_id: string;
  sales_order_number: string;
  discount_amount: string;
  application_level: string;
  promotion_type_snapshot: string;
  is_override: boolean;
  is_reversed: boolean;
  reversed_at: string | null;
  used_at: string;
}
