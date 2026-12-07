from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.accounting.models import AccountMappingType
from apps.accounting.services import deactivate_account_mapping, get_mapped_account, set_account_mapping

from .factories import make_account, make_tenant_with_business


class AccountMappingServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()
        self.cash_account = make_account(self.business, "1110", "Cash")

    def test_set_and_get_mapping(self):
        set_account_mapping(tenant=self.tenant, mapping_type=AccountMappingType.CASH, account=self.cash_account)
        resolved = get_mapped_account(tenant=self.tenant, mapping_type=AccountMappingType.CASH)
        self.assertEqual(resolved.pk, self.cash_account.pk)

    def test_setting_again_upserts(self):
        other_cash = make_account(self.business, "1111", "Petty Cash")
        set_account_mapping(tenant=self.tenant, mapping_type=AccountMappingType.CASH, account=self.cash_account)
        set_account_mapping(tenant=self.tenant, mapping_type=AccountMappingType.CASH, account=other_cash)
        resolved = get_mapped_account(tenant=self.tenant, mapping_type=AccountMappingType.CASH)
        self.assertEqual(resolved.pk, other_cash.pk)

    def test_unconfigured_mapping_raises(self):
        with self.assertRaises(ApplicationError):
            get_mapped_account(tenant=self.tenant, mapping_type=AccountMappingType.BANK)

    def test_cross_tenant_account_rejected(self):
        other_tenant, _, other_business = make_tenant_with_business()
        other_account = make_account(other_business, "1110", "Cash")
        with self.assertRaises(ApplicationError):
            set_account_mapping(tenant=self.tenant, mapping_type=AccountMappingType.CASH, account=other_account)

    def test_header_account_cannot_be_mapped(self):
        header = make_account(self.business, "1000", "Assets", allow_posting=False)
        with self.assertRaises(ApplicationError):
            set_account_mapping(tenant=self.tenant, mapping_type=AccountMappingType.CASH, account=header)

    def test_deactivated_mapping_not_resolved(self):
        mapping = set_account_mapping(tenant=self.tenant, mapping_type=AccountMappingType.CASH, account=self.cash_account)
        deactivate_account_mapping(mapping=mapping)
        with self.assertRaises(ApplicationError):
            get_mapped_account(tenant=self.tenant, mapping_type=AccountMappingType.CASH)
