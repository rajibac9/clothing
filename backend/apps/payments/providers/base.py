"""
PaymentProviderAdapter — the interface a REAL gateway integration will
implement in a future phase (spec section 14). Nothing in Phase 14
calls a real network endpoint; `providers/mock.py` is the only
implementation, and every payment/refund that needs a provider at all
goes through it. CASH (and any method with `requires_provider=False`)
never touches an adapter at all — it processes directly in
`services/payments.py`/`services/refunds.py`.
"""


class PaymentProviderAdapter:
    def initiate_payment(self, *, transaction_obj):
        """Returns a dict with at least `provider_transaction_id` and
        `provider_reference` on success. Raises `ApplicationError` on
        failure — never returns a "failed" dict silently."""
        raise NotImplementedError

    def verify_payment(self, *, transaction_obj):
        raise NotImplementedError

    def capture_payment(self, *, transaction_obj):
        raise NotImplementedError

    def cancel_payment(self, *, transaction_obj):
        raise NotImplementedError

    def refund_payment(self, *, transaction_obj):
        raise NotImplementedError

    def verify_webhook_signature(self, *, request):
        """MUST be overridden with real signature verification by any
        real provider adapter before it is safe to trust a webhook body
        (spec section 31: "never trust webhook body blindly"). There is
        no real provider in Phase 14, so there is nothing honest to
        verify against yet — see `MockPaymentProviderAdapter`'s own
        docstring for why it deliberately does NOT return True."""
        raise NotImplementedError
