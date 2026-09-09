from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.payments.services import activate_payment_method, create_payment_method, deactivate_payment_method, update_payment_method

from .factories import make_custom_method, make_tenant_with_warehouse, system_cash_method


class PaymentMethodSeedTests(TestCase):
    def test_five_system_methods_seeded(self):
        from apps.payments.models import PaymentMethod

        codes = set(PaymentMethod.objects.filter(tenant__isnull=True).values_list("code", flat=True))
        self.assertEqual(codes, {"CASH", "CARD", "BANK_TRANSFER", "DIGITAL_WALLET", "OTHER"})

    def test_cash_does_not_require_provider(self):
        self.assertFalse(system_cash_method().requires_provider)


class PaymentMethodServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()

    def test_create_tenant_custom_method(self):
        method = make_custom_method(self.tenant)
        self.assertEqual(method.tenant_id, self.tenant.id)
        self.assertFalse(method.is_system)

    def test_duplicate_code_within_tenant_rejected(self):
        make_custom_method(self.tenant, code="DUPLICATE")
        with self.assertRaises(ApplicationError):
            make_custom_method(self.tenant, name="Other", code="duplicate")

    def test_same_code_allowed_across_tenants(self):
        other_tenant, _, _, _ = make_tenant_with_warehouse()
        make_custom_method(self.tenant, code="SHARED")
        method = make_custom_method(other_tenant, code="SHARED")
        self.assertEqual(method.code, "SHARED")

    def test_system_method_cannot_be_updated(self):
        with self.assertRaises(ApplicationError):
            update_payment_method(method=system_cash_method(), name="Renamed Cash")

    def test_system_method_cannot_be_deactivated(self):
        with self.assertRaises(ApplicationError):
            deactivate_payment_method(method=system_cash_method())

    def test_tenant_method_can_be_deactivated_and_reactivated(self):
        method = make_custom_method(self.tenant)
        method = deactivate_payment_method(method=method)
        self.assertFalse(method.is_active)
        method = activate_payment_method(method=method)
        self.assertTrue(method.is_active)

    def test_code_is_uppercased(self):
        method = create_payment_method(tenant=self.tenant, name="Lower", code="lowercase-code", method_type="other")
        self.assertEqual(method.code, "LOWERCASE-CODE")
