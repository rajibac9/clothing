"""Phase 13 spec sections 14-15 — barcode/SKU/name lookup, active-only, tenant isolation, leading zeros."""

from decimal import Decimal

from django.test import TestCase

from apps.inventory.services import create_opening_stock
from apps.pos.services import lookup_product_by_barcode, search_pos_products
from apps.products.services import ProductService

from .factories import make_product, make_tenant_with_register


class ProductLookupTests(TestCase):
    def setUp(self):
        self.tenant, self.owner, self.business, self.branch, self.warehouse, self.register = make_tenant_with_register()

    def test_barcode_lookup_finds_product(self):
        product = make_product(self.tenant, sku="LOOKUP-1", barcode="5012345678900", selling_price=Decimal("9.99"))
        result = lookup_product_by_barcode(tenant=self.tenant, barcode="5012345678900", warehouse=self.warehouse)
        self.assertEqual(result["product_id"], product.public_id)
        self.assertEqual(result["unit_price"], Decimal("9.99"))
        self.assertIn("on_hand_quantity", result)

    def test_leading_zeros_preserved(self):
        make_product(self.tenant, sku="LOOKUP-2", barcode="00012345")
        result = lookup_product_by_barcode(tenant=self.tenant, barcode="00012345", warehouse=self.warehouse)
        self.assertIsNotNone(result)
        self.assertEqual(result["barcode"], "00012345")

    def test_barcode_not_found_returns_none(self):
        result = lookup_product_by_barcode(tenant=self.tenant, barcode="NOPE", warehouse=self.warehouse)
        self.assertIsNone(result)

    def test_inactive_product_excluded_from_search(self):
        product = make_product(self.tenant, sku="LOOKUP-3", name="Findable Widget")
        ProductService.archive_product(product=product)
        results = search_pos_products(tenant=self.tenant, query="Findable")
        self.assertEqual(results, [])

    def test_search_by_name(self):
        make_product(self.tenant, sku="LOOKUP-4", name="Unique Gadget")
        results = search_pos_products(tenant=self.tenant, query="Unique Gadget")
        self.assertEqual(len(results), 1)

    def test_nothing_typed_shows_the_shops_pieces_with_their_stock(self):
        shirt = make_product(self.tenant, sku="ZZ-1", name="Zari shirt")
        make_product(self.tenant, sku="AA-1", name="Aari shawl")
        create_opening_stock(warehouse=self.warehouse, product=shirt, quantity=Decimal("4"))
        results = search_pos_products(tenant=self.tenant, warehouse=self.warehouse)
        self.assertEqual([r["product_name"] for r in results], ["Aari shawl", "Zari shirt"])
        self.assertEqual([r["available_quantity"] for r in results], [Decimal("0"), Decimal("4")])

    def test_the_limit_counts_products(self):
        for n in range(4):
            make_product(self.tenant, sku=f"MANY-{n}", name=f"Many {n}")
        self.assertEqual(len(search_pos_products(tenant=self.tenant, query="many", limit=3)), 3)

    def test_search_by_sku(self):
        make_product(self.tenant, sku="FINDME-123")
        results = search_pos_products(tenant=self.tenant, query="FINDME")
        self.assertEqual(len(results), 1)

    def test_cross_tenant_barcode_never_matches(self):
        other_tenant, _, _, _, _, _ = make_tenant_with_register()
        make_product(other_tenant, sku="LOOKUP-5", barcode="9998887776")
        result = lookup_product_by_barcode(tenant=self.tenant, barcode="9998887776", warehouse=self.warehouse)
        self.assertIsNone(result)

    def test_no_cost_price_in_result(self):
        make_product(self.tenant, sku="LOOKUP-6", cost_price=Decimal("3"))
        results = search_pos_products(tenant=self.tenant, query="LOOKUP-6")
        self.assertNotIn("cost_price", results[0])
