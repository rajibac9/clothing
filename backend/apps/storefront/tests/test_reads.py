import json
import re
from decimal import Decimal

from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APITestCase

from apps.inventory.services import create_opening_stock, reserve_stock
from apps.products.services import ProductService
from apps.settings.services import revoke_store_credential, update_store

from .factories import Site, make_category, make_warehouse

API = "/api/v1/storefront"
PHOTO = "http://media.test/media/tenant/x/{}.webp"


class StoreKeyTests(APITestCase):
    def setUp(self):
        self.site = Site()

    def status(self, **changes):
        return self.client.get(f"{API}/pieces/", **{**self.site.headers, **changes}).status_code

    def test_the_right_key_on_the_right_domain_gets_in(self):
        self.assertEqual(self.status(), 200)
        self.assertEqual(self.status(HTTP_X_STORE_DOMAIN=self.site.domain.upper()), 200)
        self.site.credential.refresh_from_db()
        self.assertIsNotNone(self.site.credential.last_used_at)

    def test_every_wrong_key_gets_the_same_401(self):
        other = Site()
        key = self.site.credential.key_id
        wrong = [
            {"HTTP_AUTHORIZATION": ""},
            {"HTTP_AUTHORIZATION": "StoreKey"},
            {"HTTP_AUTHORIZATION": f"StoreKey {key}:"},
            {"HTTP_AUTHORIZATION": f"StoreKey {key}:{other.secret}"},
            {"HTTP_AUTHORIZATION": f"StoreKey key_unknown:{self.site.secret}"},
            {"HTTP_AUTHORIZATION": "StoreKey \x00:\x00"},
            {"HTTP_X_STORE_DOMAIN": other.domain},
            {"HTTP_X_STORE_DOMAIN": ""},
        ]
        for changes in wrong:
            with self.subTest(changes):
                self.assertEqual(self.status(**changes), 401)

    def test_revoked_keys_closed_stores_and_suspended_shops_are_out(self):
        update_store(store=self.site.store, fields={"is_active": False})
        self.assertEqual(self.status(), 401)
        update_store(store=self.site.store, fields={"is_active": True})
        self.site.tenant.status = "suspended"
        self.site.tenant.save()
        self.assertEqual(self.status(), 401)
        self.site.tenant.status = "active"
        self.site.tenant.save()
        revoke_store_credential(credential=self.site.credential, actor=self.site.owner)
        self.assertEqual(self.status(), 401)

    def test_a_store_key_opens_nothing_else(self):
        for path in ("/api/v1/products/", "/api/v1/online-orders/", "/api/v1/sales-orders/"):
            self.assertEqual(self.client.get(path, HTTP_X_TENANT_ID=str(self.site.tenant.public_id), **self.site.headers).status_code, 401)

    def test_a_staff_login_does_not_open_the_website_api(self):
        self.client.force_login(self.site.owner)
        self.assertEqual(self.client.get(f"{API}/pieces/").status_code, 401)


class CatalogueTests(APITestCase):
    def setUp(self):
        self.site = Site()

    def get(self, path, site=None):
        response = self.client.get(f"{API}/{path}", **(site or self.site).headers)
        return response.data["data"] if response.status_code == 200 else response.status_code

    def test_a_piece_has_sizes_in_order_final_prices_and_no_secrets(self):
        backroom = make_warehouse(self.site.business, name="Secret back room")
        create_opening_stock(warehouse=backroom, variant=self.site.small, quantity=Decimal(400), performed_by=self.site.owner)
        reserve_stock(tenant=self.site.tenant, warehouse=self.site.warehouse, variant=self.site.small, quantity=Decimal(3))
        piece = self.get("pieces/boxy-tee/")
        self.assertEqual([s["label"] for s in piece["sizes"]], ["S", "M"])
        self.assertEqual(piece["price"], "2260.00")
        small, medium = piece["variants"]
        self.assertEqual((small["available"], small["status"]), (2, "low_stock"))  # 5 on the shelf, 3 reserved
        self.assertEqual((medium["available"], medium["status"]), (5, "in_stock"))
        raw = re.sub(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}", "", json.dumps(piece).lower())  # an id may hold any number
        for secret in ("cost", "777", "on_hand", "reserved", "warehouse", "back room", "400"):
            self.assertNotIn(secret, raw)

    def test_stock_is_capped_at_ten(self):
        self.site.add_variant(self.site.add_product("Big pile"), "S", stock=500)
        [row] = self.get("stock/?piece=big-pile")["big-pile"]["variants"].values()
        self.assertEqual((row["available"], row["status"]), (10, "in_stock"))

    def test_only_finished_products_show_and_health_says_why(self):
        for name, fields in {
            "Not published": {"metadata": {}},
            "Truthy only": {"metadata": {"storefront": {"published": "yes", "approved": 1}}},
            "Not approved": {"metadata": {"storefront": {"published": True}}},
            "Vat outside": {"tax_inclusive": False},
            "Sub paisa": {"selling_price": Decimal("10.005")},
        }.items():
            self.site.add_variant(self.site.add_product(name, **fields), "S", stock=1)
        self.site.add_product("No sizes")
        self.site.add_product("Draft", status="draft")
        self.assertEqual([p["slug"] for p in self.get("pieces/")], ["boxy-tee"])
        hidden = {h["slug"]: h["reason"] for h in self.get("health/")["hidden"]}
        self.assertEqual(set(hidden), {"not-published", "truthy-only", "not-approved", "vat-outside", "sub-paisa", "no-sizes"})
        for slug in [*hidden, "draft", "nothing"]:
            self.assertEqual(self.get(f"pieces/{slug}/"), 404)
            self.assertEqual(self.get(f"stock/?piece={slug}"), {})

    def test_one_shop_never_sees_another(self):
        other = Site()
        other.add_variant(other.add_product("Only theirs"), "S", stock=1)
        self.assertEqual(self.get("pieces/only-theirs/"), 404)
        self.assertEqual(self.get("stock/?piece=only-theirs"), {})
        self.assertNotIn("only-theirs", [p["slug"] for p in self.get("pieces/")])

    def test_a_parent_category_shows_its_childrens_pieces(self):
        parent = make_category(self.site.tenant, name="Womens wear")
        child = make_category(self.site.tenant, name="Kurtis", parent=parent)
        make_category(self.site.tenant, name="Empty")
        self.site.add_variant(self.site.add_product("Rani pink", category=child), "S", stock=1)
        self.assertEqual({c["slug"]: c["count"] for c in self.get("collections/")}, {"womens-wear": 1, "kurtis": 1})
        self.assertEqual([p["slug"] for p in self.get("collections/womens-wear/")["pieces"]], ["rani-pink"])
        self.assertEqual(self.get("collections/nope/"), 404)

    def test_photos_are_sorted_by_role_or_caption_and_foreign_ones_dropped(self):
        with self.settings(STOREFRONT_MEDIA_ORIGIN="http://media.test"):
            for name, fields in {
                "plain": {},
                "front": {"role": "front", "alt_text": "Red tee"},
                "back": {"alt_text": "cutout-back: Red tee"},
                "collar": {"role": "detail", "alt_text": "Collar"},
            }.items():
                ProductService.add_image(product=self.site.product, image_url=PHOTO.format(name), **fields)
            for url in ("https://evil.test/media/x.webp", "http://media.test/media/../private/x.pdf"):
                ProductService.add_image(product=self.site.product, image_url=url)
            piece = self.get("pieces/boxy-tee/")
        self.assertEqual([i["url"] for i in piece["images"]], ["/media/tenant/x/plain.webp"])
        self.assertEqual((piece["cutout"]["url"], piece["cutout"]["back"]), ("/media/tenant/x/front.webp", "/media/tenant/x/back.webp"))
        self.assertEqual([d["caption"] for d in piece["details"]], ["Collar"])

    def test_world_tells_the_truth_about_vat_and_shops(self):
        world = self.get("world/")
        self.assertEqual(world["host"], self.site.domain)
        self.assertEqual(world["commerce"], {"enabled": True, "vat": True, "payFirst": None})
        self.assertEqual(world["locations"], [])  # no opening hours given, so no shop is listed
        self.assertEqual([z["fee"] for z in world["delivery"]["zones"]], ["100.00", "200.00"])

    def test_owner_mistakes_in_the_settings_never_crash_it(self):
        for bad in ([], "x", {"fashion_space": []}, {"fashion_space": {"delivery": {"zones": "x"}, "hours": [], "contact": 3, "commerce": {"warehouse_id": "nope"}}}):
            self.site.tenant.settings = bad
            self.site.tenant.save()
            self.assertIsInstance(self.get("world/"), dict)
            self.assertIn(self.client.get(f"{API}/pieces/boxy-tee/", **self.site.headers).status_code, (200, 503))

    def test_listing_does_not_ask_the_database_once_per_product(self):
        def queries():
            with CaptureQueriesContext(connection) as seen:
                self.get("pieces/")
            return len(seen)

        queries()  # the first call also stamps the key as used
        few = queries()
        for i in range(6):
            self.site.add_variant(self.site.add_product(f"Tee {i}"), "S", stock=1)
        self.assertEqual(queries(), few)
