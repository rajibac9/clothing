export interface Currency {
  code: string;
  name: string;
  symbol: string;
  decimal_places: number;
}

/** GET /settings/business/ -- a facade composing Tenant + BusinessProfile
 * + BusinessSettings into one response (apps.settings.selectors.
 * get_business_settings_view); never a duplicate model on the frontend
 * either -- one flat shape mirroring the backend's own composition. */
export interface BusinessSettings {
  name: string;
  legal_name: string;
  email: string;
  phone: string;
  logo: string | null;
  country: string;
  currency: string;
  language: string;
  timezone: string;
  business_type: string | null;
  registration_number: string;
  tax_number: string;
  website: string;
  description: string;
  address_line_1: string;
  address_line_2: string;
  city: string;
  state_province: string;
  postal_code: string;
  display_name: string;
  support_email: string;
  alternate_phone: string;
  facebook_url: string;
  instagram_url: string;
  twitter_url: string;
  date_format: string | null;
  time_format: string | null;
  number_format: string | null;
  multi_currency_enabled: boolean;
  allowed_currencies: string[];
}

export interface SalesSettings {
  default_customer_id: string | null;
  require_customer: boolean;
  require_salesperson: boolean;
  allow_line_discount: boolean;
  allow_order_discount: boolean;
  max_discount_percent: string | null;
  discount_approval_threshold_percent: string | null;
}

export interface PurchaseSettings {
  default_supplier_id: string | null;
  default_warehouse_id: string | null;
  require_purchase_approval: boolean;
  approval_threshold_amount: string | null;
  allow_purchase_without_supplier: boolean;
}

export interface POSSettings {
  default_warehouse_id: string | null;
  default_payment_method_id: string | null;
  auto_print_receipt: boolean;
  ask_customer: boolean;
  allow_hold_sale: boolean;
  allow_discount: boolean;
  allow_return: boolean;
}

export interface TaxSettings {
  tax_enabled: boolean;
  prices_include_tax: boolean;
  tax_display_mode: string;
}

export interface DocumentSettings {
  show_customer_address: boolean;
  show_tax: boolean;
  show_sku: boolean;
  show_discount: boolean;
  show_payment_method: boolean;
  show_barcode: boolean;
  invoice_footer_text: string;
  invoice_terms_text: string;
  receipt_footer_text: string;
}

export interface EcommerceSettings {
  enabled: boolean;
  auto_publish_products: boolean;
  require_publish_approval: boolean;
}

export interface Store {
  id: string;
  name: string;
  domain: string;
  is_active: boolean;
  inventory_sync_mode: string;
  price_sync_mode: string;
}

export interface StoreCredential {
  id: string;
  key_id: string;
  is_active: boolean;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  secret?: string;
}

export interface DocumentPrefix {
  document_type: string;
  prefix: string;
}

export interface OnboardingStatus {
  items: Record<string, { required: boolean; complete: boolean }>;
  setup_complete: boolean;
}
