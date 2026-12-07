from django.test import TestCase

from common.exceptions.exceptions import ApplicationError

from apps.returns.models import ReturnReason
from apps.returns.services import activate_return_reason, deactivate_return_reason, update_return_reason

from .factories import make_return_reason, make_tenant_with_warehouse, system_damaged_reason


class ReturnReasonSeedTests(TestCase):
    def test_six_system_reasons_seeded(self):
        codes = set(ReturnReason.objects.filter(tenant__isnull=True).values_list("code", flat=True))
        self.assertEqual(codes, {"DAMAGED", "WRONG_ITEM", "DEFECTIVE", "SIZE_FIT", "NO_LONGER_NEEDED", "OTHER"})


class ReturnReasonServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.warehouse = make_tenant_with_warehouse()

    def test_create_tenant_custom_reason(self):
        reason = make_return_reason(self.tenant, code="CUSTOM1")
        self.assertEqual(reason.tenant_id, self.tenant.id)
        self.assertFalse(reason.is_system)

    def test_duplicate_code_within_tenant_rejected(self):
        make_return_reason(self.tenant, code="DUPCODE")
        with self.assertRaises(ApplicationError):
            make_return_reason(self.tenant, name="Other", code="dupcode")

    def test_system_reason_cannot_be_updated(self):
        with self.assertRaises(ApplicationError):
            update_return_reason(reason=system_damaged_reason(), name="Renamed")

    def test_system_reason_cannot_be_deactivated(self):
        with self.assertRaises(ApplicationError):
            deactivate_return_reason(reason=system_damaged_reason())

    def test_tenant_reason_can_be_deactivated_and_reactivated(self):
        reason = make_return_reason(self.tenant, code="TOGGLE1")
        reason = deactivate_return_reason(reason=reason)
        self.assertFalse(reason.is_active)
        reason = activate_return_reason(reason=reason)
        self.assertTrue(reason.is_active)

    def test_code_is_uppercased(self):
        reason = make_return_reason(self.tenant, code="lowercase-code")
        self.assertEqual(reason.code, "LOWERCASE-CODE")
