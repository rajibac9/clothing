"""POS settings — spec sections 32-35, 92 (validation)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.payments.models import PaymentMethod
from apps.payments.tests.factories import make_custom_method
from apps.warehouses.tests.factories import make_warehouse

from .factories import make_tenant_with_business


class POSSettingsAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_defaults(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/settings/pos/", **self._headers())
        self.assertTrue(response.data["data"]["auto_print_receipt"])
        self.assertTrue(response.data["data"]["allow_hold_sale"])

    def test_set_default_warehouse_and_payment_method(self):
        warehouse = make_warehouse(self.business)
        cash = PaymentMethod.objects.get(tenant__isnull=True, code="CASH")
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            "/api/v1/settings/pos/",
            {"default_warehouse_id": str(warehouse.public_id), "default_payment_method_id": str(cash.public_id)},
            format="json", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data["data"]["default_warehouse_id"], str(warehouse.public_id))
        self.assertEqual(response.data["data"]["default_payment_method_id"], str(cash.public_id))

    def test_another_shops_payment_method_is_rejected_and_our_own_accepted(self):
        other_tenant, _owner, _business = make_tenant_with_business()
        theirs = make_custom_method(other_tenant)
        ours = make_custom_method(self.tenant)
        self.client.force_authenticate(user=self.owner)
        for method, expected in ((theirs, status.HTTP_404_NOT_FOUND), (ours, status.HTTP_200_OK)):
            response = self.client.patch(
                "/api/v1/settings/pos/", {"default_payment_method_id": str(method.public_id)},
                format="json", **self._headers(),
            )
            self.assertEqual(response.status_code, expected, response.data)

    def test_cross_tenant_warehouse_rejected(self):
        from .factories import make_tenant_with_business as make_other

        other_tenant, other_owner, other_business = make_other()
        other_warehouse = make_warehouse(other_business)

        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            "/api/v1/settings/pos/", {"default_warehouse_id": str(other_warehouse.public_id)}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_toggle_flags(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            "/api/v1/settings/pos/", {"allow_discount": False, "ask_customer": True}, format="json", **self._headers()
        )
        self.assertFalse(response.data["data"]["allow_discount"])
        self.assertTrue(response.data["data"]["ask_customer"])
