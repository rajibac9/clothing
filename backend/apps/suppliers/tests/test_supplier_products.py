"""Phase 09 spec sections 12-24, 39-42, 50 — the SupplierProduct
relationship."""

from decimal import Decimal

from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase

from apps.products.services import UnitService
from apps.suppliers.services import SupplierProductService
from common.exceptions.exceptions import ApplicationError

from .factories import make_product, make_supplier, make_supplier_product, make_tenant_with_owner, make_variant, make_variant_attribute


class SupplierProductServiceTests(TestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.supplier = make_supplier(self.tenant)
        self.product = make_product(self.tenant, sku="SPROD-1")

    def test_simple_product_relationship(self):
        sp = make_supplier_product(self.tenant, self.supplier, product=self.product, unit_cost=Decimal("9.50"))
        self.assertIsNone(sp.variant)
        self.assertEqual(sp.unit_cost, Decimal("9.50"))

    def test_variant_relationship(self):
        color, options = make_variant_attribute(self.tenant, "SPColor", ["Black", "White"])
        variant = make_variant(self.product, sku="SPROD-1-BLK", attribute_pairs=[(color, options["Black"])])
        sp = make_supplier_product(self.tenant, self.supplier, product=self.product, variant=variant, unit_cost=Decimal("5.20"))
        self.assertEqual(sp.variant, variant)
        self.assertEqual(sp.product, self.product)

    def test_variant_must_belong_to_given_product(self):
        other_product = make_product(self.tenant, sku="SPROD-OTHER")
        color, options = make_variant_attribute(self.tenant, "SPColor2", ["Red"])
        mismatched_variant = make_variant(other_product, sku="SPROD-OTHER-RED", attribute_pairs=[(color, options["Red"])])
        with self.assertRaises(ApplicationError):
            SupplierProductService.create_supplier_product(
                tenant=self.tenant, supplier=self.supplier, product=self.product, variant=mismatched_variant
            )

    def test_supplier_sku_distinct_from_erp_sku(self):
        sp = make_supplier_product(self.tenant, self.supplier, product=self.product, supplier_sku="NIKE-TS-8821")
        self.assertEqual(sp.supplier_sku, "NIKE-TS-8821")
        self.assertEqual(self.product.sku, "SPROD-1")  # untouched

    def test_multiple_suppliers_for_same_product_different_costs(self):
        supplier_b = make_supplier(self.tenant, name="Supplier B", code="SUP-B")
        make_supplier_product(self.tenant, self.supplier, product=self.product, unit_cost=Decimal("5.20"))
        make_supplier_product(self.tenant, supplier_b, product=self.product, unit_cost=Decimal("5.00"))
        self.assertEqual(self.product.supplier_products.count(), 2)

    def test_duplicate_relationship_rejected_simple_product(self):
        make_supplier_product(self.tenant, self.supplier, product=self.product)
        with self.assertRaises(ApplicationError):
            make_supplier_product(self.tenant, self.supplier, product=self.product)

    def test_duplicate_relationship_rejected_variant(self):
        color, options = make_variant_attribute(self.tenant, "SPColor3", ["Blue"])
        variant = make_variant(self.product, sku="SPROD-1-BLU", attribute_pairs=[(color, options["Blue"])])
        make_supplier_product(self.tenant, self.supplier, product=self.product, variant=variant)
        with self.assertRaises(ApplicationError):
            make_supplier_product(self.tenant, self.supplier, product=self.product, variant=variant)

    def test_same_product_different_variant_allowed(self):
        color, options = make_variant_attribute(self.tenant, "SPColor4", ["Green", "Yellow"])
        v1 = make_variant(self.product, sku="SPROD-1-GRN", attribute_pairs=[(color, options["Green"])])
        v2 = make_variant(self.product, sku="SPROD-1-YLW", attribute_pairs=[(color, options["Yellow"])])
        make_supplier_product(self.tenant, self.supplier, product=self.product, variant=v1)
        make_supplier_product(self.tenant, self.supplier, product=self.product, variant=v2)  # no exception

    def test_moq_must_be_positive_when_supplied(self):
        with self.assertRaises(ApplicationError):
            make_supplier_product(self.tenant, self.supplier, product=self.product, minimum_order_quantity=Decimal("0"))

    def test_order_multiple_must_be_positive_when_supplied(self):
        with self.assertRaises(ApplicationError):
            make_supplier_product(self.tenant, self.supplier, product=self.product, order_multiple=Decimal("-5"))

    def test_lead_time_non_negative(self):
        with self.assertRaises(ApplicationError):
            make_supplier_product(self.tenant, self.supplier, product=self.product, lead_time_days=-1)

    def test_moq_and_order_multiple_stored(self):
        sp = make_supplier_product(
            self.tenant, self.supplier, product=self.product,
            minimum_order_quantity=Decimal("50"), order_multiple=Decimal("10"), lead_time_days=7,
        )
        self.assertEqual(sp.minimum_order_quantity, Decimal("50"))
        self.assertEqual(sp.order_multiple, Decimal("10"))
        self.assertEqual(sp.lead_time_days, 7)

    def test_quantity_precision_validated_against_unit(self):
        pcs = UnitService.create_unit(tenant=self.tenant, code="SPPCS", name="Supplier Pieces", decimal_precision=0)
        product = make_product(self.tenant, sku="SPROD-PCS", unit=pcs)
        with self.assertRaises(ApplicationError):
            make_supplier_product(self.tenant, self.supplier, product=product, minimum_order_quantity=Decimal("1.5"))

    def test_preferred_supplier_is_per_sellable_item(self):
        """Section 22's core example: different variants of the SAME
        product may have different preferred suppliers simultaneously."""
        supplier_b = make_supplier(self.tenant, name="Supplier B", code="SUP-B2")
        color, options = make_variant_attribute(self.tenant, "SPColor5", ["Black", "White"])
        black = make_variant(self.product, sku="SPROD-1-BLK2", attribute_pairs=[(color, options["Black"])])
        white = make_variant(self.product, sku="SPROD-1-WHT2", attribute_pairs=[(color, options["White"])])

        sp_black = make_supplier_product(self.tenant, self.supplier, product=self.product, variant=black, is_preferred=True)
        sp_white = make_supplier_product(self.tenant, supplier_b, product=self.product, variant=white, is_preferred=True)

        sp_black.refresh_from_db()
        sp_white.refresh_from_db()
        self.assertTrue(sp_black.is_preferred)
        self.assertTrue(sp_white.is_preferred)

    def test_setting_new_preferred_clears_old_one_for_same_item(self):
        supplier_b = make_supplier(self.tenant, name="Supplier B", code="SUP-B3")
        sp_a = make_supplier_product(self.tenant, self.supplier, product=self.product, is_preferred=True)
        sp_b = make_supplier_product(self.tenant, supplier_b, product=self.product)

        SupplierProductService.set_preferred_supplier(supplier_product=sp_b)

        sp_a.refresh_from_db()
        sp_b.refresh_from_db()
        self.assertFalse(sp_a.is_preferred)
        self.assertTrue(sp_b.is_preferred)

    def test_inactive_relationship_cannot_be_made_preferred(self):
        sp = make_supplier_product(self.tenant, self.supplier, product=self.product)
        SupplierProductService.deactivate_supplier_product(supplier_product=sp)
        with self.assertRaises(ApplicationError):
            SupplierProductService.set_preferred_supplier(supplier_product=sp)

    def test_deactivate_preserves_history(self):
        sp = make_supplier_product(self.tenant, self.supplier, product=self.product, is_preferred=True)
        SupplierProductService.deactivate_supplier_product(supplier_product=sp)
        sp.refresh_from_db()
        self.assertFalse(sp.is_active)
        self.assertFalse(sp.is_preferred)
        # Still exists — not deleted.
        self.assertTrue(self.product.supplier_products.filter(pk=sp.pk).exists())

    def test_cross_tenant_supplier_rejected(self):
        other_tenant, _ = make_tenant_with_owner()
        foreign_supplier = make_supplier(other_tenant, name="Foreign Supplier")
        with self.assertRaises(ApplicationError):
            SupplierProductService.create_supplier_product(tenant=self.tenant, supplier=foreign_supplier, product=self.product)

    def test_cross_tenant_product_rejected(self):
        other_tenant, _ = make_tenant_with_owner()
        foreign_product = make_product(other_tenant, sku="FOREIGN-PROD")
        with self.assertRaises(ApplicationError):
            SupplierProductService.create_supplier_product(tenant=self.tenant, supplier=self.supplier, product=foreign_product)


class SupplierProductAPITests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.supplier = make_supplier(self.tenant)
        self.product = make_product(self.tenant, sku="SPROD-API-1")

    def _headers(self, tenant=None):
        return {"HTTP_X_TENANT_ID": str((tenant or self.tenant).public_id)}

    def test_create_supplier_product_via_api(self):
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/supplier-products/",
            {
                "supplier_id": str(self.supplier.public_id),
                "product_id": str(self.product.public_id),
                "supplier_sku": "NIKE-8821",
                "unit_cost": "12.50",
                "currency": "USD",
                "minimum_order_quantity": "10",
                "order_multiple": "10",
                "lead_time_days": 7,
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["data"]["unit_cost"], "12.5000")
        self.assertEqual(response.data["data"]["lead_time_days"], 7)

    def test_the_list_names_each_product(self):
        make_supplier_product(self.tenant, self.supplier, product=self.product)
        self.client.force_authenticate(user=self.owner)
        response = self.client.get("/api/v1/supplier-products/", **self._headers())
        self.assertEqual(response.data["results"][0]["product_name"], self.product.name)

    def test_set_preferred_via_patch(self):
        supplier_b = make_supplier(self.tenant, name="Supplier B", code="SUP-B4")
        sp_a = make_supplier_product(self.tenant, self.supplier, product=self.product, is_preferred=True)
        sp_b = make_supplier_product(self.tenant, supplier_b, product=self.product)

        self.client.force_authenticate(user=self.owner)
        response = self.client.patch(
            f"/api/v1/supplier-products/{sp_b.public_id}/", {"is_preferred": True}, format="json", **self._headers()
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        sp_a.refresh_from_db()
        self.assertFalse(sp_a.is_preferred)

    def test_filter_by_supplier_and_preferred(self):
        make_supplier_product(self.tenant, self.supplier, product=self.product, is_preferred=True)
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(
            f"/api/v1/supplier-products/?supplier={self.supplier.public_id}&is_preferred=true", **self._headers()
        )
        self.assertEqual(response.data["count"], 1)

    def test_delete_deactivates(self):
        sp = make_supplier_product(self.tenant, self.supplier, product=self.product)
        self.client.force_authenticate(user=self.owner)
        response = self.client.delete(f"/api/v1/supplier-products/{sp.public_id}/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        sp.refresh_from_db()
        self.assertFalse(sp.is_active)

    def test_nested_product_suppliers_endpoint(self):
        make_supplier_product(self.tenant, self.supplier, product=self.product, unit_cost=Decimal("5.20"))
        self.client.force_authenticate(user=self.owner)
        response = self.client.get(f"/api/v1/products/{self.product.public_id}/suppliers/", **self._headers())
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)

    def test_cross_tenant_product_link_rejected_via_api(self):
        other_tenant, other_owner = make_tenant_with_owner()
        foreign_product = make_product(other_tenant, sku="FOREIGN-API")
        self.client.force_authenticate(user=self.owner)
        response = self.client.post(
            "/api/v1/supplier-products/",
            {"supplier_id": str(self.supplier.public_id), "product_id": str(foreign_product.public_id)},
            format="json",
            **self._headers(),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
