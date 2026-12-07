"""
MockPaymentProviderAdapter — the only `PaymentProviderAdapter`
implementation in Phase 14 (spec section 14: "provide a clean
abstraction/mock implementation that future providers can plug into").
Always succeeds immediately, synchronously, inside the caller's own
`transaction.atomic()` block — this is exactly why spec section 28's
"don't hold a DB transaction open while waiting for a real provider"
warning doesn't apply yet: there is no real network call anywhere in
this phase. A future real adapter (Stripe, Khalti, ...) is the one that
must restructure its caller into the create-pending/commit/call-
provider/verify/commit shape section 28 describes; this mock has
nothing to wait for.
"""

import uuid

from .base import PaymentProviderAdapter


class MockPaymentProviderAdapter(PaymentProviderAdapter):
    def initiate_payment(self, *, transaction_obj):
        return {
            "provider_transaction_id": f"MOCK-{uuid.uuid4().hex[:12].upper()}",
            "provider_reference": f"mock-success-{transaction_obj.transaction_number}",
        }

    def verify_payment(self, *, transaction_obj):
        return {"verified": True}

    def capture_payment(self, *, transaction_obj):
        return {"captured": True}

    def cancel_payment(self, *, transaction_obj):
        return {"cancelled": True}

    def refund_payment(self, *, transaction_obj):
        return {
            "provider_transaction_id": f"MOCK-REFUND-{uuid.uuid4().hex[:12].upper()}",
            "provider_reference": f"mock-refund-{transaction_obj.transaction_number}",
        }

    def verify_webhook_signature(self, *, request):
        """Deliberately always False — a mock has no real secret to
        verify against, and silently returning True would let a future
        real provider's webhook view be copy-pasted without ever
        implementing real verification. `views/webhooks.py` treats
        `False` as "reject the webhook", not "ignore it"."""
        return False


def get_provider_adapter(provider):
    """The one place a `PaymentProvider` row resolves to a real adapter
    instance. Every provider in Phase 14 resolves to the mock — a
    future phase adds real branches here (e.g. `if provider.code ==
    "STRIPE": return StripeAdapter()`) without touching any caller."""
    return MockPaymentProviderAdapter()
