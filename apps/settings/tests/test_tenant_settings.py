"""Business settings facade — spec sections 9-13, 47-48, 59, 70, 90."""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.inventory.services import create_opening_stock
from apps.products.tests.factories import make_product
from apps.roles.tests.factories import add_member, make_user
from apps.sales.services import create_sales_order
from apps.warehouses.tests.factories import make_warehouse

from .factories import make_tenant_with_business


class BusinessSettingsAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_business()

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_get_composes_tenant_and_profile_and_own_fields(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/settings/business/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data["data"]
        self.assertEqual(data["name"], self.tenant.name)
        self.assertEqual(data["currency"], self.tenant.currency)
        self.assertEqual(data["display_name"], "")

    def test_patch_updates_across_all_three_owning_models(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            "/api/v1/settings/business/",
            {"legal_name": "Fancy Pvt. Ltd.", "website": "https://fancystore.example", "display_name": "Fancy Store"},
            format="json", **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.tenant.refresh_from_db()
        self.assertEqual(self.tenant.legal_name, "Fancy Pvt. Ltd.")
        self.assertEqual(response.data["data"]["website"], "https://fancystore.example")
        self.assertEqual(response.data["data"]["display_name"], "Fancy Store")

    def test_unknown_field_is_silently_ignored_never_mass_assigned(self):
        """spec section 74 — the write serializer's own explicit field
        allowlist means an unrecognized key is simply dropped by DRF
        before `services.py` ever sees it (the standard, project-wide
        DRF Serializer behavior) — never written anywhere, which is the
        actual security property spec section 74 cares about."""
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch("/api/v1/settings/business/", {"totally_made_up_field": "x"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn("totally_made_up_field", response.data["data"])

    def test_currency_change_allowed_before_any_transactions(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch("/api/v1/settings/business/", {"currency": "USD"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.tenant.refresh_from_db()
        self.assertEqual(self.tenant.currency, "USD")

    def test_currency_change_blocked_once_financial_history_exists(self):
        warehouse = make_warehouse(self.business)
        product = make_product(self.tenant, selling_price=Decimal("10"))
        create_opening_stock(warehouse=warehouse, product=product, quantity=Decimal("5"))
        create_sales_order(
            tenant=self.tenant, warehouse=warehouse, currency=self.tenant.currency,
            lines=[{"product": product, "quantity": Decimal("1"), "unit_price": Decimal("10")}],
        )
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch("/api/v1/settings/business/", {"currency": "EUR"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.tenant.refresh_from_db()
        self.assertNotEqual(self.tenant.currency, "EUR")

    def test_unknown_currency_code_rejected(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.patch("/api/v1/settings/business/", {"currency": "ZZZ"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_manager_cannot_change_currency_without_manage_permission(self):
        manager = make_user("settings_mgr_currency")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        self.client.force_authenticate(user=manager)
        response = self.client.patch("/api/v1/settings/business/", {"currency": "USD"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_manager_can_still_update_non_currency_fields(self):
        manager = make_user("settings_mgr_other")
        add_member(self.tenant, manager, role_codes=["STORE_MANAGER"])
        self.client.force_authenticate(user=manager)
        response = self.client.patch("/api/v1/settings/business/", {"display_name": "Manager Edit"}, format="json", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)


class CurrencyCatalogAPITests(APITestCase):
    def test_currency_list_is_seeded_and_readable(self):
        tenant, owner, business = make_tenant_with_business()
        self.client.force_authenticate(user=owner)
        response = self.client.get("/api/v1/settings/currencies/", HTTP_X_TENANT_ID=str(tenant.public_id))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        codes = [row["code"] for row in response.data]
        self.assertIn("NPR", codes)
        self.assertIn("USD", codes)
