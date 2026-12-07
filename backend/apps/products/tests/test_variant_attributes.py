"""Phase 07 spec section 76 — ATTRIBUTES (21-26), COMBINATIONS (27-31)."""

from rest_framework import status
from rest_framework.test import APITestCase

from apps.products.services import AttributeOptionService, AttributeService, ProductVariantService
from apps.products.services.variant import compute_combination_signature
from common.exceptions.exceptions import ApplicationError

from .factories import make_product, make_tenant_with_owner
from .variant_factories import make_variant, make_variant_attribute


class VariantAttributeTests(APITestCase):
    def setUp(self):
        self.tenant, self.owner = make_tenant_with_owner()
        self.product = make_product(self.tenant, sku="ATTR-BASE")
        self.color, self.color_options = make_variant_attribute(self.tenant, "Color", ["Black", "White"])
        self.size, self.size_options = make_variant_attribute(self.tenant, "Size", ["S", "M", "L"])

    def _headers(self):
        return {"HTTP_X_TENANT_ID": str(self.tenant.public_id)}

    def _create_via_api(self, sku, attributes):
        self.client.force_authenticate(user=self.owner)
        return self.client.post(
            "/api/v1/variants/",
            {"product_id": str(self.product.public_id), "sku": sku, "attributes": attributes},
            format="json",
            **self._headers(),
        )

    def test_21_variant_can_have_attribute_values(self):
        response = self._create_via_api(
            "V-BLK-M", [{"attribute_code": "color", "option_code": "black"}, {"attribute_code": "size", "option_code": "m"}]
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        values = {a["attribute_code"]: a["option_value"] for a in response.data["data"]["attributes"]}
        self.assertEqual(values, {"color": "Black", "size": "M"})

    def test_22_duplicate_attribute_on_same_variant_rejected(self):
        variant = make_variant(self.product, sku="DUPATTR-1")
        with self.assertRaises(ApplicationError):
            ProductVariantService.update_variant(
                variant=variant,
                attribute_pairs=[
                    (self.color, self.color_options["Black"]),
                    (self.color, self.color_options["White"]),
                ],
            )

    def test_23_cross_tenant_attribute_rejected(self):
        other_tenant, _ = make_tenant_with_owner()
        foreign_attr, foreign_opts = make_variant_attribute(other_tenant, "Foreign", ["X"])
        response = self._create_via_api("XT-1", [{"attribute_code": foreign_attr.code, "option_code": "x"}])
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_24_cross_tenant_option_rejected_at_service_layer(self):
        """Defense in depth: an option from a DIFFERENT attribute (even
        same tenant) must never be attachable to this attribute."""
        other_attr, other_opts = make_variant_attribute(self.tenant, "Material", ["Cotton"])
        with self.assertRaises(ApplicationError):
            ProductVariantService.create_variant(
                product=self.product,
                sku="MISMATCH-1",
                attribute_pairs=[(self.color, other_opts["Cotton"])],
            )

    def test_25_inactive_option_cannot_be_used_for_new_variant(self):
        AttributeOptionService.deactivate_option(option=self.color_options["Black"])
        with self.assertRaises(ApplicationError):
            ProductVariantService.create_variant(
                product=self.product, sku="INACTIVE-OPT-1", attribute_pairs=[(self.color, self.color_options["Black"])]
            )

    def test_26_required_attribute_consistency(self):
        """Once a product's first variant establishes Color+Size as its
        dimensions, a later variant supplying only Color is rejected —
        this project's chosen implementation of "required attributes"
        (see services/variant.py's module docstring)."""
        make_variant(
            self.product,
            sku="FIRST-1",
            attribute_pairs=[(self.color, self.color_options["Black"]), (self.size, self.size_options["S"])],
        )
        with self.assertRaises(ApplicationError):
            ProductVariantService.create_variant(
                product=self.product, sku="PARTIAL-1", attribute_pairs=[(self.color, self.color_options["White"])]
            )

    def test_27_duplicate_combination_rejected(self):
        make_variant(
            self.product,
            sku="COMBO-1",
            attribute_pairs=[(self.color, self.color_options["Black"]), (self.size, self.size_options["M"])],
        )
        with self.assertRaises(ApplicationError):
            ProductVariantService.create_variant(
                product=self.product,
                sku="COMBO-2",
                attribute_pairs=[(self.color, self.color_options["Black"]), (self.size, self.size_options["M"])],
            )

    def test_28_attribute_ordering_does_not_create_duplicate_variants(self):
        make_variant(
            self.product,
            sku="ORDER-1",
            attribute_pairs=[(self.color, self.color_options["Black"]), (self.size, self.size_options["L"])],
        )
        with self.assertRaises(ApplicationError):
            # Same combination, reversed order.
            ProductVariantService.create_variant(
                product=self.product,
                sku="ORDER-2",
                attribute_pairs=[(self.size, self.size_options["L"]), (self.color, self.color_options["Black"])],
            )

    def test_29_different_combinations_allowed(self):
        v1 = make_variant(
            self.product,
            sku="DIFF-1",
            attribute_pairs=[(self.color, self.color_options["Black"]), (self.size, self.size_options["S"])],
        )
        v2 = make_variant(
            self.product,
            sku="DIFF-2",
            attribute_pairs=[(self.color, self.color_options["Black"]), (self.size, self.size_options["M"])],
        )
        self.assertNotEqual(v1.combination_signature, v2.combination_signature)

    def test_30_partial_combinations_allowed(self):
        """Not every Color x Size cell needs to exist — White/L may
        simply never be created, and that's fine."""
        make_variant(
            self.product,
            sku="PARTIAL-A",
            attribute_pairs=[(self.color, self.color_options["Black"]), (self.size, self.size_options["S"])],
        )
        make_variant(
            self.product,
            sku="PARTIAL-B",
            attribute_pairs=[(self.color, self.color_options["White"]), (self.size, self.size_options["M"])],
        )
        self.assertEqual(self.product.variants.count(), 2)

    def test_31_combination_signature_deterministic(self):
        sig_a = compute_combination_signature([("color", "black"), ("size", "m")])
        sig_b = compute_combination_signature([("size", "m"), ("color", "black")])
        sig_c = compute_combination_signature([("Color", "Black"), ("Size", "M")])
        self.assertEqual(sig_a, sig_b)
        self.assertEqual(sig_a, sig_c)
        self.assertEqual(sig_a, "color:black|size:m")

    def test_non_variant_attribute_rejected(self):
        descriptive = AttributeService.create_attribute(tenant=self.tenant, name="Notes", data_type="text")
        with self.assertRaises(ApplicationError):
            ProductVariantService.create_variant(
                product=self.product, sku="NONVARIANT-1", attribute_pairs=[(descriptive, self.color_options["Black"])]
            )

    def test_default_variant_with_no_attributes_allowed(self):
        variant = make_variant(self.product, sku="DEFAULT-1")
        self.assertEqual(variant.combination_signature, "")
        # A second attribute-less variant for the SAME product is still a duplicate combination.
        with self.assertRaises(ApplicationError):
            make_variant(self.product, sku="DEFAULT-2")
