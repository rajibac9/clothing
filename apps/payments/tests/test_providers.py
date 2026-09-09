from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.payments.services import deactivate_provider, update_provider

from .factories import make_provider, make_tenant_with_warehouse


class PaymentProviderServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()

    def test_create_provider(self):
        provider = make_provider(self.tenant)
        self.assertEqual(provider.tenant_id, self.tenant.id)
        self.assertTrue(provider.is_active)

    def test_configuration_reference_is_not_a_secret_field(self):
        provider = make_provider(self.tenant, configuration_reference="vault://secrets/testgw")
        self.assertEqual(provider.configuration_reference, "vault://secrets/testgw")

    def test_duplicate_code_within_tenant_rejected(self):
        make_provider(self.tenant, code="DUPGW")
        with self.assertRaises(ApplicationError):
            make_provider(self.tenant, name="Other", code="dupgw")

    def test_same_code_allowed_across_tenants(self):
        other_tenant, _, _, _ = make_tenant_with_warehouse()
        make_provider(self.tenant, code="SHAREDGW")
        provider = make_provider(other_tenant, code="SHAREDGW")
        self.assertEqual(provider.code, "SHAREDGW")

    def test_update_provider(self):
        provider = make_provider(self.tenant)
        provider = update_provider(provider=provider, name="Renamed Gateway")
        self.assertEqual(provider.name, "Renamed Gateway")

    def test_deactivate_provider(self):
        provider = make_provider(self.tenant)
        provider = deactivate_provider(provider=provider)
        self.assertFalse(provider.is_active)
