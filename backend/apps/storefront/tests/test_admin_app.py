from rest_framework.test import APITestCase

from apps.accounts.models import User
from apps.branches.models import Branch
from apps.settings.models import Store
from apps.storefront.services import orders
from apps.storefront.services.shop import Shop
from apps.storefront.serializers import PlaceOrderSerializer
from apps.storefront.website_settings import DAYS

from .factories import Site, make_warehouse

URL = "/api/v1/settings/website/"
COLOURS = {"ground": "#e2e3de", "ink": "#161d1a", "stone": "#1f4d3d", "earth": "#c8452b"}
WEEK = {day: [["10:00", "19:30"]] for day in DAYS}


class WebsiteSettingsTests(APITestCase):
    def setUp(self):
        self.site = Site()
        self.client.force_authenticate(self.site.owner)
        self.as_shop = {"HTTP_X_TENANT_ID": str(self.site.tenant.public_id)}
        self.branch = Branch.objects.filter(business=self.site.business).first() or Branch.objects.create(business=self.site.business, name="Main", code="JHM")
        Branch.objects.filter(pk=self.branch.pk).update(address_line_1="Jhamsikhel Road", city="Lalitpur")

    def patch(self, **body):
        return self.client.patch(URL, body, format="json", **self.as_shop)

    def test_the_checklist_empties_as_the_owner_fills_it_in(self):
        before = self.client.get(URL, **self.as_shop).data["data"]
        self.assertEqual([p["section"] for p in before["problems"]], ["style", "style", "contact", "contact", "hours"])
        response = self.patch(
            archetype="streetwear", story="c-rack", tokens=COLOURS, brand_name_ne="कालो धागो", since={"ad": 2019, "bs": 2076},
            contact={"whatsapp": "+977 980-0000001"}, policy={"return_days": 7}, hours={self.branch.code: WEEK},
            locations={self.branch.code: {"frontage": "shutter"}},
        )  # fmt: skip
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["data"]["problems"], [])
        world = self.client_class().get("/api/v1/storefront/world/", **self.site.headers).data["data"]
        self.assertEqual((world["tokens"], world["brand"]["nameNe"], world["hours"]), (COLOURS, "कालो धागो", {self.branch.code: WEEK}))

    def test_a_section_left_out_is_left_alone(self):
        kept = {"scene": {"dressing": "textile"}, "locations": {self.branch.code: {"shop_front_photo": "/media/a.webp"}}}
        self.site.tenant.settings = {"pos": 1, "fashion_space": kept}
        self.site.tenant.save()
        self.patch(policy={"return_days": 14}, locations={self.branch.code: {"frontage": "mall"}})
        self.site.tenant.refresh_from_db()
        own = self.site.tenant.settings["fashion_space"]
        self.assertEqual(self.site.tenant.settings["pos"], 1)
        self.assertEqual(own["scene"], {"dressing": "textile"})
        self.assertEqual(own["locations"][self.branch.code], {"shop_front_photo": "/media/a.webp", "frontage": "mall"})

    def test_what_would_close_the_shop_is_refused_here(self):
        zone = {"code": "a", "label": "A", "fee": "100", "eta": "1 day", "cod": True}
        other = Site()
        for body in (
            {"tokens": {**COLOURS, "ink": "#cccccc"}},
            {"tokens": {**COLOURS, "stone": "red"}},
            {"contact": {"whatsapp": "01-5555555"}},
            {"contact": {"viber": "9812345678"}},
            {"contact": {"whatsapp": "9812345678", "order_channel": "viber"}},
            {"policy": {"return_days": 3}},
            {"delivery": {"zones": [zone, zone]}},
            {"delivery": {"zones": [{**zone, "fee": "-5"}]}},
            {"delivery": {"zones": [zone, {**zone, "code": "b"}]}},  # both for everywhere else
            {"delivery": {"zones": [{**zone, "districts": ["Kaski"]}, {**zone, "code": "b", "districts": ["Kaski", "Chitwan"]}]}},
            {"delivery": {"zones": [{**zone, "districts": ["Atlantis"]}]}},
            {"delivery": {"zones": [{**zone, "code": str(i)} for i in range(7)]}},
            {"hours": {self.branch.code: {**WEEK, "sun": [["19:00", "10:00"]]}}},
            {"hours": {self.branch.code: {"sun": []}}},
            {"hours": {"NOT-OURS": WEEK}},
            {"closures": {self.branch.code: [{"date": "2026-02-31", "label": "Holi"}]}},
            {"colophon": "two\nlines"},
            {"commerce": {"warehouse_id": str(other.warehouse.public_id)}},
        ):
            self.assertEqual(self.patch(**body).status_code, 400, body)

    def test_the_chosen_warehouse_is_the_one_sold_from(self):
        spare = make_warehouse(self.site.business, name="Spare")
        self.assertEqual(self.patch(commerce={"warehouse_id": str(spare.public_id)}).status_code, 200)
        stock = self.client_class().get("/api/v1/storefront/stock/?piece=boxy-tee", **self.site.headers).data["data"]
        self.assertTrue(all(v["available"] == 0 for v in stock["boxy-tee"]["variants"].values()))

    def test_an_area_saved_before_districts_were_asked_for_shows_the_ones_it_means(self):
        data = self.client.get(URL, **self.as_shop).data["data"]
        self.assertEqual([(z["code"], z["districts"], z["by_area"]) for z in data["delivery"]["zones"]], [("valley", ["Kathmandu", "Lalitpur", "Bhaktapur"], False), ("outside", [], False)])
        self.assertEqual(len(data["districts"]), 77)
        self.assertEqual(self.patch(delivery=data["delivery"]).status_code, 200)

    def test_a_shop_without_a_website_yet_can_prepare_one(self):
        Store.objects.all().delete()
        data = self.client.get(URL, **self.as_shop).data["data"]
        self.assertIn("store", [p["section"] for p in data["problems"]])

    def test_only_this_shops_people(self):
        self.client.force_authenticate(Site().owner)
        self.assertEqual(self.client.get(URL, **self.as_shop).status_code, 404)


class ShopListTests(APITestCase):
    def test_a_platform_admin_sees_every_shop_and_who_needs_attention(self):
        quiet, busy = Site("quiet.test"), Site("busy.test")
        for _ in range(2):
            one = [{"variant_id": str(busy.small.public_id), "quantity": 1}]
            serializer = PlaceOrderSerializer(data=busy.order("x", lines=one, expected_total="2360.00"))
            serializer.is_valid(raise_exception=True)
            orders.place_order(Shop(busy.store), email="sita@example.com", data=serializer.validated_data)
        self.client.force_authenticate(busy.owner)
        self.assertEqual(self.client.get("/api/v1/shops/").status_code, 403)

        self.client.force_authenticate(User.objects.create_superuser(email="root@example.com", password="x-Long-pass-1"))
        rows = self.client.get("/api/v1/shops/").data["results"]
        self.assertEqual([(r["sites"][0]["domain"], r["waiting_orders"], r["online_orders"]) for r in rows], [("busy.test", 2, 2), ("quiet.test", 0, 0)])
        found = self.client.get("/api/v1/shops/?search=QUIET").data["results"]
        self.assertEqual([r["id"] for r in found], [str(quiet.tenant.public_id)])
        self.assertNotIn("sita@example.com", str(rows))


class SiteAddressTests(APITestCase):
    def test_a_pasted_address_becomes_the_sites_own(self):
        site = Site()
        self.client.force_authenticate(site.owner)
        add = lambda domain: self.client.post("/api/v1/settings/ecommerce/stores/", {"name": "S", "domain": domain}, format="json", HTTP_X_TENANT_ID=str(site.tenant.public_id))  # noqa: E731
        self.assertEqual(add("https://www.New-Shop.com.np/home").data["data"]["domain"], "new-shop.com.np")
        for bad in ("localhost", "127.0.0.1", "a b.com", "http://"):
            self.assertEqual(add(bad).status_code, 400, bad)
