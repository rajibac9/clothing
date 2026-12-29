"""Where a shopper can have it sent, what that costs, and the pin on the map."""

from rest_framework.test import APIClient, APITestCase

from apps.sales.models import SalesOrder
from apps.shipping.models import CourierBranch
from apps.shipping.services import places

from .factories import BALUWATAR, FAR, ZONES, Site
from .test_checkout import CheckoutCase

API = "/api/v1/storefront"


def zones(site, *rows):
    site.tenant.settings = {"fashion_space": {"delivery": {"zones": list(rows)}}}
    site.tenant.save()


class AreaTests(APITestCase):
    def setUp(self):
        self.site = Site()

    def areas(self):
        r = APIClient().get(f"{API}/delivery-areas/", **self.site.headers)
        self.assertEqual(r.status_code, 200, r.data)
        return {d["name"]: d for d in r.data["data"]}

    def test_districts_go_by_their_own_names_and_areas_are_readable(self):
        CourierBranch.objects.filter(name="BALUWATAR").update(areas=["BALUWATAR", "UNKNOWN LOCATON (NEED TO CALL CUSTOMER)", "MAHARAJGUNJ."])
        CourierBranch.objects.create(courier="pickndrop", name="INDIA", district="India", synced_at="2026-12-28T00:00Z")
        found = self.areas()
        self.assertEqual(list(found), ["Chitwan", "Kathmandu"])
        ktm, far = found["Kathmandu"], found["Chitwan"]
        self.assertEqual((ktm["province"], ktm["eta"], ktm["cod"], far["cod"]), ("Bagmati", "1-2 days", True, False))
        self.assertEqual([a[0] for a in ktm["branches"][0]["areas"]], ["Baluwatar", "Maharajgunj"])
        self.assertEqual([(b["label"], b["fee"], b["areas"][0][0]) for b in far["branches"]], [("Bharatpur", "200.00", "Bharatpur")])

    def test_the_owner_may_charge_what_an_area_costs_but_never_less_than_their_fee(self):
        fees = lambda: [d["branches"][0]["fee"] for d in self.areas().values()]  # noqa: E731
        zones(self.site, {**ZONES[0], "fee": "120", "by_area": True}, {**ZONES[1], "fee": "150", "by_area": True})
        self.assertEqual(fees(), ["170.00", "120.00"])
        CourierBranch.objects.update(fee=None)
        self.assertEqual(fees(), ["150.00", "120.00"])

    def test_a_district_belongs_to_the_area_that_names_it(self):
        zones(self.site, {**ZONES[1], "districts": []}, {**ZONES[0], "code": "near", "districts": ["Chitwan"]})
        self.assertEqual({k: d["cod"] for k, d in self.areas().items()}, {"Chitwan": True, "Kathmandu": False})
        zones(self.site, {**ZONES[0], "districts": ["Chitwan"]})
        self.assertEqual(list(self.areas()), ["Chitwan"])  # nowhere else is delivered to

    def test_before_the_first_fetch_the_list_we_were_given_is_used(self):
        CourierBranch.objects.all().delete()
        found = self.areas()
        self.assertEqual((len(found), CourierBranch.objects.count()), (76, 590))
        basundhara = next(b for b in found["Kathmandu"]["branches"] if b["name"] == "BASUNDHARA")
        self.assertEqual(basundhara["town"], "Kathmandu Metropolitan City")
        self.assertIn(["Dhumbarahi", 27.725, 85.3407], [list(a) for a in basundhara["areas"]])
        self.assertEqual(places.find_branch("SATDOBATO")[1:], ("Lalitpur", "Bagmati"))
        self.assertEqual({places.district_key(d) for d in found} - {places.district_key(d) for d in places.district_names()}, set())


class PlaceTests(CheckoutCase):
    def test_the_pin_is_kept_with_the_address(self):
        address = {**BALUWATAR, "tole": "House 12", "area": "MAHARAJGUNJ", "latitude": "27.7401234", "longitude": 85.33}
        self.assertEqual(self.place(self.site.order(self.proof(), address=address)).status_code, 400)  # finer than a map can say
        address["latitude"] = "27.740123"
        r = self.place(self.site.order(self.proof(), address=address))
        self.assertEqual(r.status_code, 201, r.data)
        to = SalesOrder.objects.get().shipping_address_snapshot
        self.assertEqual((to["latitude"], to["longitude"], to["address_line_1"]), ("27.740123", "85.330000", "House 12, Maharajgunj, Ward 4"))
        self.assertNotIn("27.74", str(r.data))  # the shopper's page has a link anyone could pass on

    def test_what_is_wrong_with_the_address_is_said_beside_its_box(self):
        proof = self.proof()
        for field, changes in [
            ("area", {"area": "Thamel"}),
            ("area", {"branch": "MOON"}),
            ("area", {"branch": "BHARATPUR"}),
            ("pin", {"latitude": "27.7"}),
            ("pin", {"latitude": "28.6", "longitude": "77.2"}),
        ]:
            with self.subTest(changes):
                r = self.place(self.site.order(proof, address={**BALUWATAR, **changes}))
                self.assertEqual((r.status_code, list(r.data["errors"]["address"])), (400, [field]))

    def test_the_area_decides_the_fee(self):
        zones(self.site, ZONES[0], {**ZONES[1], "fee": "150", "by_area": True})
        order = {"address": FAR, "payment_method": "advance"}
        self.assertRefused(self.place(self.site.order(self.proof(), expected_total="4670.00", **order)), 409, "total_changed")
        r = self.place(self.site.order(self.proof(), expected_total="4690.00", **order))
        self.assertEqual((r.status_code, r.data["data"]["delivery"]), (201, {"label": "Outside the Valley", "fee": "170.00", "eta": "3-5 days"}))
