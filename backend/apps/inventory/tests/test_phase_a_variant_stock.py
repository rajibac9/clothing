"""
Phase A — Tests for 4.4 Variant-Level Stock Management across Receiving,
Adjustments, Transfers, POS Barcode Checkout, and Sales Returns.
"""

from decimal import Decimal

from rest_framework import status
from rest_framework.test import APITestCase

from apps.branches.tests.factories import make_branch
from apps.inventory.models import InventoryBalance
from apps.inventory.services import create_opening_stock, get_or_create_item
from apps.pos.services import add_cart_item, checkout_pos_cart, create_cart, create_register, lookup_product_by_barcode, open_session
from apps.products.services import AttributeService, ProductVariantService
from apps.warehouses.tests.factories import make_tenant_with_owner_and_business, make_warehouse
from apps.products.tests.factories import make_product


class PhaseAVariantStockManagementTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner, self.business = make_tenant_with_owner_and_business()
        self.branch = make_branch(self.business)
        self.warehouse = make_warehouse(self.business, branch=self.branch, code="WH-1", name="Main Store WH")
        self.warehouse_2 = make_warehouse(self.business, branch=self.branch, code="WH-2", name="Branch 2 WH")

        self.product = make_product(
            self.tenant,
            name="Denim Jacket",
            sku="DJ-01",
            status="active",
            selling_price=Decimal("3200.0000"),
            cost_price=Decimal("1800.0000"),
        )
        seeded = AttributeService.seed_retail_presets(tenant=self.tenant)
        size_attr = next(a for a in seeded if a.code == "size")
        color_attr = next(a for a in seeded if a.code == "color")

        self.var_m_black = ProductVariantService.create_variant(
            product=self.product,
            sku="DJ-01-BLK-M",
            barcode="2000001000019",
            status="active",
            selling_price=Decimal("3200.0000"),
            cost_price=Decimal("1800.0000"),
            attribute_pairs=[
                (size_attr, size_attr.options.get(code="m")),
                (color_attr, color_attr.options.get(code="black")),
            ],
        )
        self.var_l_black = ProductVariantService.create_variant(
            product=self.product,
            sku="DJ-01-BLK-L",
            barcode="2000001000026",
            status="active",
            selling_price=Decimal("3400.0000"),
            cost_price=Decimal("1900.0000"),
            attribute_pairs=[
                (size_attr, size_attr.options.get(code="l")),
                (color_attr, color_attr.options.get(code="black")),
            ],
        )

        self.item_m = get_or_create_item(product=self.product, variant=self.var_m_black)
        self.item_l = get_or_create_item(product=self.product, variant=self.var_l_black)

        create_opening_stock(
            warehouse=self.warehouse, product=self.product, variant=self.var_m_black, quantity=Decimal("10"), performed_by=self.owner
        )
        create_opening_stock(
            warehouse=self.warehouse, product=self.product, variant=self.var_l_black, quantity=Decimal("8"), performed_by=self.owner
        )

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def test_inventory_filter_by_size_and_color_and_variant_attributes_payload(self):
        self.client.force_authenticate(user=self.owner)
        res = self.client.get("/api/v1/inventory/?size=m&color=black&has_variant=true", **self._headers())
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.data)
        self.assertEqual(res.data["count"], 1)
        row = res.data["results"][0]
        self.assertEqual(row["variant_id"], str(self.var_m_black.public_id))
        self.assertEqual(row["sku"], "DJ-01-BLK-M")
        attr_codes = {a["attribute_code"]: a["option_code"] for a in row["variant_attributes"]}
        self.assertEqual(attr_codes, {"size": "m", "color": "black"})

    def test_pos_barcode_lookup_and_sale_deducts_only_target_variant_stock(self):
        # Barcode lookup resolves the exact M/Black variant
        hit = lookup_product_by_barcode(
            tenant=self.tenant, barcode="2000001000019", warehouse=self.warehouse
        )
        self.assertIsNotNone(hit)
        self.assertEqual(hit["variant_id"], self.var_m_black.public_id)
        self.assertEqual(hit["available_quantity"], Decimal("10"))

        # Complete a POS sale of 3 units of M/Black
        register = create_register(
            business=self.business, branch=self.branch, warehouse=self.warehouse, name="Reg-1", code="REG1"
        )
        session = open_session(
            tenant=self.tenant, register=register, cashier=self.owner, opening_cash=Decimal("1000")
        )
        cart = create_cart(tenant=self.tenant, session=session, created_by=self.owner)
        add_cart_item(cart=cart, product=self.product, variant=self.var_m_black, quantity=Decimal("3"))
        checkout_pos_cart(cart=cart, actor=self.owner)

        bal_m = InventoryBalance.objects.get(warehouse=self.warehouse, item=self.item_m)
        bal_l = InventoryBalance.objects.get(warehouse=self.warehouse, item=self.item_l)
        self.assertEqual(bal_m.on_hand_quantity, Decimal("7"))
        self.assertEqual(bal_l.on_hand_quantity, Decimal("8"))  # L/Black untouched!

    def test_variant_stock_transfer_moves_exact_variant_between_warehouses(self):
        self.client.force_authenticate(user=self.owner)
        create_res = self.client.post(
            "/api/v1/inventory/transfers/",
            {
                "source_warehouse_id": str(self.warehouse.public_id),
                "destination_warehouse_id": str(self.warehouse_2.public_id),
                "reference": "TRF-VAR-1",
                "lines": [{"variant_id": str(self.var_m_black.public_id), "quantity": "4"}],
            },
            format="json",
            **self._headers(),
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED, create_res.data)
        transfer_id = create_res.data["data"]["id"]

        self.client.post(f"/api/v1/inventory/transfers/{transfer_id}/approve/", **self._headers())
        complete_res = self.client.post(f"/api/v1/inventory/transfers/{transfer_id}/complete/", **self._headers())
        self.assertEqual(complete_res.status_code, status.HTTP_200_OK)

        bal_src = InventoryBalance.objects.get(warehouse=self.warehouse, item=self.item_m)
        bal_dst = InventoryBalance.objects.get(warehouse=self.warehouse_2, item=self.item_m)
        self.assertEqual(bal_src.on_hand_quantity, Decimal("6"))
        self.assertEqual(bal_dst.on_hand_quantity, Decimal("4"))
