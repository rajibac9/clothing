import uuid
from decimal import Decimal
from io import StringIO

from django.core.management import call_command
from rest_framework.test import APIClient, APITestCase

from apps.customers.models import Customer
from apps.payments.models import PaymentMethod
from apps.roles.tests.factories import add_member, make_user
from apps.sales.models import SalesOrder
from apps.shipping.services import parcels

from .factories import BALUWATAR, FAR, Site

API = "/api/v1"


class ChatOrderTests(APITestCase):
    def setUp(self):
        self.site = Site()
        self.cash, _ = PaymentMethod.objects.get_or_create(code="CASH", tenant=None, defaults={"name": "Cash", "method_type": "cash", "is_system": True})

    def call(self, method, path, body=None, user=None):
        client = APIClient()
        client.force_authenticate(user or self.site.owner)
        return getattr(client, method)(f"{API}/{path}", body, format="json", HTTP_X_TENANT_ID=str(self.site.tenant.public_id))

    def order(self, status=201, user=None, **changes):
        body = {
            "request_key": str(uuid.uuid4()), "source": "instagram", "name": "Sita  Rai", "phone": "+977 981-2345678", "address": BALUWATAR,
            "lines": [{"variant_id": str(self.site.small.public_id), "quantity": 2}], **changes,
        }  # fmt: skip
        r = self.call("post", "chat-orders/", body, user)
        self.assertEqual(r.status_code, status, r.data)
        return SalesOrder.objects.get(public_id=r.data["data"]["id"]) if status < 300 else str(r.data)

    def lookup(self, phone="9812345678"):
        return self.call("get", f"chat-orders/lookup/?phone={phone}").data["data"]

    def test_ready_to_send_in_one_go(self):
        order = self.order()
        self.assertEqual((order.status, order.source, order.shipping_amount, order.total_amount), ("confirmed", "instagram", Decimal("100"), Decimal("4620")))
        self.assertEqual((order.customer.mobile_phone, order.customer_name_snapshot), ("9812345678", "Sita Rai"))
        self.assertEqual((order.shipping_address_snapshot["branch"], order.shipping_address_snapshot["district"]), ("BALUWATAR", "Kathmandu"))
        self.assertEqual((parcels.why_not_sendable(order), parcels.cash_to_collect(order)), (None, Decimal("4620.00")))

    def test_the_same_form_twice_is_one_order(self):
        key = str(uuid.uuid4())
        self.assertEqual(self.order(request_key=key).pk, self.order(status=200, request_key=key).pk)

    def test_paid_partly_with_a_price_they_agreed_on(self):
        lines = [{"variant_id": str(self.site.small.public_id), "quantity": 1, "unit_price": "2000"}]
        order = self.order(lines=lines, discount="100", delivery_fee="50", paid_amount="500", paid_with=str(self.cash.public_id))
        self.assertEqual((order.total_amount, order.payment.amount_paid, parcels.cash_to_collect(order)), (Decimal("1950"), Decimal("500"), Decimal("1450.00")))

    def test_somebody_who_collects_it(self):
        order = self.order(address=None, source="walk_in")
        self.assertEqual((order.shipping_amount, order.shipping_address_snapshot), (0, {}))

    def test_known_by_phone_however_it_was_written(self):
        self.assertEqual((self.lookup()["customer"], self.lookup()["recent"]), (None, []))
        order = self.order()
        Customer.objects.update(mobile_phone="+977-98 1234 5678")
        found = self.lookup("981 234 5678")
        self.assertEqual((found["customer"]["name"], found["address"]["area"], found["counts"]), ("Sita Rai", "Baluwatar", {"orders": 1, "returned": 0, "cancelled": 0}))
        self.assertEqual([(o["number"], o["source"]) for o in found["recent"]], [(order.order_number, "Instagram")])
        self.order(name="Sita R", source="phone")
        self.assertEqual((Customer.objects.count(), self.lookup()["counts"]["orders"]), (1, 2))

    def test_what_is_refused(self):
        self.assertIn("Nepali mobile", self.order(400, phone="123"))
        self.assertIn("not a valid choice", self.order(400, source="website"))
        self.assertIn("Say how they paid", self.order(400, paid_amount="10"))
        self.assertIn("more than the goods", self.order(400, discount="99999"))
        self.assertIn("exceeds the remaining", self.order(400, paid_amount="99999", paid_with=str(self.cash.public_id)))
        self.assertIn("Choose your area", self.order(400, address={**BALUWATAR, "area": "Nowhere"}))
        self.order(400, lines=[{"variant_id": str(self.site.small.public_id), "quantity": 99}])  # not that many in stock
        self.assertFalse(SalesOrder.objects.exists() or Customer.objects.exists())

    def test_another_shops_piece_and_a_person_without_the_right(self):
        self.order(404, lines=[{"variant_id": str(Site().small.public_id), "quantity": 1}])
        call_command("seed_rbac", stdout=StringIO())
        cashier = make_user()
        add_member(self.site.tenant, cashier, ["CASHIER"])
        self.order(user=cashier)
        self.assertIn("selling price", self.order(403, user=cashier, lines=[{"variant_id": str(self.site.small.public_id), "quantity": 1, "unit_price": "1"}]))
        stranger = make_user()
        add_member(self.site.tenant, stranger)
        self.order(403, user=stranger)

    def test_the_form(self):
        data = self.call("get", "chat-orders/form/").data["data"]
        fees = {b["name"]: b["fee"] for d in data["areas"] for b in d["branches"]}
        self.assertEqual((fees["BALUWATAR"], fees["BHARATPUR"]), ("100.00", "200.00"))
        self.assertNotIn("website", [s["value"] for s in data["sources"]])
        self.assertIn("Cash", [m["name"] for m in data["payment_methods"]])

    def test_a_shop_without_delivery_areas_types_the_fee(self):
        self.site.tenant.settings = {}
        self.site.tenant.save()
        self.assertEqual(self.call("get", "chat-orders/form/").status_code, 200)
        self.assertIn("Type the delivery fee", self.order(400))
        self.assertEqual(self.order(delivery_fee="170", address=FAR).shipping_amount, Decimal("170"))

    def test_the_source_can_be_put_right_but_never_made_up(self):
        order = self.order()
        self.assertEqual(self.call("patch", f"sales-orders/{order.public_id}/", {"source": "tiktok"}).data["data"]["source_label"], "TikTok")
        self.assertEqual(self.call("patch", f"sales-orders/{order.public_id}/", {"source": "website"}).status_code, 400)
        self.assertEqual(self.call("get", "sales-orders/?source=tiktok,viber").data["count"], 1)
        SalesOrder.objects.update(source="website")
        self.assertIn("say this themselves", str(self.call("patch", f"sales-orders/{order.public_id}/", {"source": "viber"}).data))
