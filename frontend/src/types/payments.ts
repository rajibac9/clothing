export interface PaymentTransaction {
  id: string;
  payment_id: string;
  transaction_number: string;
  transaction_type: string;
  payment_method_name: string;
  provider_name: string | null;
  amount: string;
  currency: string;
  status: string;
  amount_tendered: string | null;
  change_amount: string | null;
  provider_transaction_id: string;
  provider_reference: string;
  internal_reference: string;
  failure_code: string;
  failure_message: string;
  refund_of_id: string | null;
  refund_reason: string;
  created_by_email: string | null;
  initiated_at: string;
  completed_at: string | null;
  failed_at: string | null;
}

export interface Payment {
  id: string;
  sales_order_id: string;
  sales_order_number: string;
  amount_due: string;
  amount_paid: string;
  amount_refunded: string;
  remaining_amount: string;
  refundable_amount: string;
  currency: string;
  status: string;
  created_by_email: string | null;
  created_at: string;
  updated_at: string;
  transactions?: PaymentTransaction[];
}

export interface ProcessPaymentInput {
  payment_method_id: string;
  amount: string;
  amount_tendered?: string;
  provider_id?: string;
  internal_reference?: string;
}

export interface CreateRefundInput {
  transaction_id: string;
  amount: string;
  reason?: string;
}

export interface PaymentMethod {
  id: string;
  name: string;
  code: string;
  method_type: string;
  description: string;
  is_active: boolean;
  requires_provider: boolean;
  is_system: boolean;
  created_at: string;
}

export interface PaymentMethodInput {
  name?: string;
  code?: string;
  method_type?: string;
  description?: string;
  requires_provider?: boolean;
}

export interface PaymentProvider {
  id: string;
  name: string;
  code: string;
  provider_type: string;
  configuration_reference: string;
  is_active: boolean;
  created_at: string;
}

export interface PaymentProviderInput {
  name?: string;
  code?: string;
  provider_type?: string;
  configuration_reference?: string;
}
