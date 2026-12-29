import re
import threading
import uuid
from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.core import mail
from django.db import connection
from django.test import TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from apps.customers.models import Customer
from apps.customers.services import create_customer
from apps.inventory.models import InventoryBalance
from apps.sales.models import SalesOrder
from apps.sales.services import cancel_sales_order
from apps.settings.services import update_tax_settings
from apps.storefront.models import EmailCode, OnlineOrder
from apps.storefront.services.email_codes import forget_old_codes
from apps.storefront.services.orders import expire_holds

from .factories import BALUWATAR, FAR, Site

API = "/api/v1/storefront"


class CheckoutCase(APITestCase):
    def setUp(self):
        self.site = Site()

    def post(self, path, body, site=None, **headers):
        return self.client.post(f"{API}/checkout/{path}/", body, format="json", **(site or self.site).headers, **headers)

    def send(self, email="sita@example.com", **headers):
        return self.post("email/send", {"email": email}, **headers)

    def last_code(self):
        return re.search(r"\b\d{6}\b", mail.outbox[-1].subject).group()

    def proof(self, email="sita@example.com"):
        EmailCode.objects.all().delete()
        self.assertEqual(self.send(email).status_code, 200)
        return self.post("email/verify", {"email": email, "code": self.last_code()}).data["data"]["emailProof"]

    def place(self, body):
        with self.captureOnCommitCallbacks(execute=True):
            return self.post("place", body)

    def available(self, variant=None):
        return InventoryBalance.objects.get(item__variant=variant or self.site.small, warehouse=self.site.warehouse).available_quantity

    def assertRefused(self, response, status, code):
        self.assertEqual((response.status_code, str(response.data.get("errors", {}).get("code"))), (status, code), response.data)


class QuoteTests(CheckoutCase):
    def quote(self, lines, branch="BALUWATAR"):
        return self.post("quote", {"lines": [{"variant_id": str(v), "quantity": q} for v, q in lines], "branch": branch}).data["data"]

    def test_vat_is_the_part_inside_never_added(self):
        q = self.quote([(self.site.small.public_id, 1), (self.site.medium.public_id, 1), (self.site.small.public_id, 1)])
        self.assertEqual((q["subtotal"], q["vatIncluded"], q["total"]), ("6780.00", "780.00", "6880.00"))
        self.assertEqual([(line["size"], line["quantity"]) for line in q["lines"]], [("S", 2), ("M", 1)])
        self.assertTrue(q["canOrder"])
        self.assertEqual([(m["code"], m["available"], m["comingSoon"]) for m in q["paymentMethods"]], [("cod", True, False), ("advance", False, False), ("esewa", False, True)])

    def test_a_shop_without_vat_claims_none(self):
        update_tax_settings(tenant=self.site.tenant, business=self.site.business, actor=self.site.owner, fields={"tax_enabled": False})
        self.assertIsNone(self.quote([(self.site.small.public_id, 1)])["vatIncluded"])

    def test_it_says_what_stands_in_the_way(self):
        small = self.site.small.public_id
        self.assertEqual(self.quote([(small, 1)], branch="")["problem"], "choose_area")
        self.assertEqual(self.quote([(small, 1)], branch="MOON")["problem"], "choose_area")
        far = self.quote([(small, 1)], branch="BHARATPUR")  # no cash at the door there, so it is paid for first
        self.assertEqual((far["problem"], [m["code"] for m in far["paymentMethods"] if m["available"]]), (None, ["advance"]))
        q = self.quote([(small, 6), (uuid.uuid4(), 1), (Site().small.public_id, 1)])
        self.assertEqual([line["problem"] for line in q["lines"]], ["not_enough", "unavailable", "unavailable"])
        self.assertEqual((q["problem"], q["canOrder"]), ("check_lines", False))

    def test_bad_input_is_a_400(self):
        for lines in ([], [{"variant_id": "x", "quantity": 1}], [{"variant_id": str(uuid.uuid4()), "quantity": 0}], [{"variant_id": str(uuid.uuid4()), "quantity": 11}]):
            self.assertEqual(self.post("quote", {"lines": lines}).status_code, 400)


class EmailCodeTests(CheckoutCase):
    def test_a_code_works_once_and_is_never_stored(self):
        self.send(" Sita@Example.com ")
        code = self.last_code()
        self.assertEqual(mail.outbox[-1].to, ["sita@example.com"])
        self.assertNotIn(code, EmailCode.objects.get().code_hash)
        body = {"email": "sita@example.com", "code": code}
        self.assertEqual(self.post("email/verify", body).status_code, 200)
        self.assertRefused(self.post("email/verify", body), 400, "bad_code")

    def test_five_wrong_guesses_end_it(self):
        self.send()
        code = self.last_code()
        wrong = f"{(int(code) + 1) % 10**6:06d}"
        for _ in range(5):
            self.assertRefused(self.post("email/verify", {"email": "sita@example.com", "code": wrong}), 400, "bad_code")
        self.assertRefused(self.post("email/verify", {"email": "sita@example.com", "code": code}), 400, "bad_code")

    def test_codes_expire_and_belong_to_one_shop_and_email(self):
        self.send()
        code = self.last_code()
        self.assertRefused(self.post("email/verify", {"email": "sita@example.com", "code": code}, site=Site()), 400, "bad_code")
        self.assertRefused(self.post("email/verify", {"email": "ram@example.com", "code": code}), 400, "bad_code")
        EmailCode.objects.update(expires_at=timezone.now())
        self.assertRefused(self.post("email/verify", {"email": "sita@example.com", "code": code}), 400, "bad_code")

    def test_limits_per_email_and_per_shopper(self):
        self.assertEqual(self.send().status_code, 200)
        self.assertRefused(self.send(), 429, "too_many_codes")
        for _ in range(4):
            EmailCode.objects.update(created_at=timezone.now() - timedelta(minutes=2))
            self.assertEqual(self.send().status_code, 200)
        EmailCode.objects.update(created_at=timezone.now() - timedelta(minutes=2))
        self.assertRefused(self.send(), 429, "too_many_codes")
        for i in range(20):
            self.assertEqual(self.send(f"p{i}@example.com", HTTP_X_SHOPPER_IP="10.0.0.1").status_code, 200)
        self.assertRefused(self.send("p99@example.com", HTTP_X_SHOPPER_IP="10.0.0.1"), 429, "too_many_codes")
        self.assertEqual(self.send("p99@example.com", HTTP_X_SHOPPER_IP="10.0.0.2").status_code, 200)

    def test_a_mail_failure_is_said_and_not_counted(self):
        with patch("apps.storefront.emails.EmailMessage.send", side_effect=OSError("down")):
            self.assertRefused(self.send(), 503, "email_failed")
        self.assertEqual(self.send().status_code, 200)

    def test_old_codes_are_forgotten(self):
        self.send()
        self.assertEqual(forget_old_codes(), 0)
        self.assertEqual(forget_old_codes(now=timezone.now() + timedelta(days=2)), 1)


class PlaceOrderTests(CheckoutCase):
    def test_an_order_holds_stock_and_lands_in_the_erp(self):
        response = self.place(self.site.order(self.proof()))
        self.assertEqual(response.status_code, 201, response.data)
        data = response.data["data"]
        order = SalesOrder.objects.get()
        self.assertEqual((order.status, order.total_amount, order.shipping_amount), ("confirmed", Decimal("4620"), Decimal("100")))
        self.assertEqual((order.customer_name_snapshot, order.customer_phone_snapshot), ("Sita Rai", "9812345678"))
        self.assertEqual(order.shipping_address_snapshot["address_line_1"], "Baluwatar, Ward 4")
        to = order.shipping_address_snapshot
        self.assertEqual([to[k] for k in ("province", "district", "area", "branch")], ["Bagmati", "Kathmandu", "Baluwatar", "BALUWATAR"])
        self.assertNotIn("latitude", to)
        self.assertEqual(order.customer.email, "sita@example.com")
        self.assertEqual(self.available(), 3)
        self.assertEqual((data["stage"], data["total"], data["vatIncluded"]), ("received", "4620.00", "520.00"))
        to_shopper, to_shop = mail.outbox[-2:]
        self.assertEqual((to_shopper.to, to_shop.to), (["sita@example.com"], ["shop@example.com"]))
        self.assertIn("9812345678", to_shop.subject)
        self.assertIn(f"https://{self.site.domain}/order/{data['id']}", to_shopper.body)

    def test_sending_it_twice_gives_one_order(self):
        body = self.site.order(self.proof())
        first, again = self.place(body), self.place(body)
        self.assertEqual((first.status_code, again.status_code), (201, 200))
        self.assertEqual(first.data["data"]["id"], again.data["data"]["id"])
        self.assertEqual((SalesOrder.objects.count(), self.available()), (1, 3))
        self.assertRefused(self.place({**body, "name": "Someone else"}), 409, "key_reused")

    def test_it_needs_a_proof_for_this_shop(self):
        for proof in ("", "x", self.proof() + "x"):
            self.assertIn(self.place(self.site.order(proof or "-")).status_code, (400, 403))
        other = Site()
        self.assertRefused(self.post("place", other.order(self.proof()), site=other), 403, "email_not_verified")
        self.assertEqual(SalesOrder.objects.count(), 0)

    def test_nothing_is_kept_when_it_cannot_be_placed(self):
        proof = self.proof()
        small = str(self.site.small.public_id)
        for status, code, changes in [
            (409, "total_changed", {"expected_total": "1.00"}),
            (409, "check_lines", {"lines": [{"variant_id": small, "quantity": 6}]}),
            (400, "payment_unavailable", {"address": FAR, "expected_total": "4720.00"}),
            (400, "payment_unavailable", {"payment_method": "advance"}),
            (400, "payment_unavailable", {"payment_method": "esewa"}),
        ]:
            with self.subTest(code):
                self.assertRefused(self.place(self.site.order(proof, **changes)), status, code)
        for changes in ({"phone": "12345"}, {"phone": "015912345"}, {"name": " "}, {"address": {**BALUWATAR, "tole": ""}}):
            self.assertEqual(self.place(self.site.order(proof, **changes)).status_code, 400)
        self.assertEqual((SalesOrder.objects.count(), Customer.objects.count(), self.available()), (0, 0, 5))

    def test_a_known_customer_is_reused_and_not_rewritten(self):
        known = create_customer(tenant=self.site.tenant, customer_type="individual", first_name="Sita", last_name="Old", email="SITA@example.com", phone="014400000")
        self.assertEqual(self.place(self.site.order(self.proof())).status_code, 201)
        known.refresh_from_db()
        self.assertEqual((known.last_name, known.phone, known.mobile_phone), ("Old", "014400000", ""))
        self.assertEqual(SalesOrder.objects.get().customer, known)

    def test_a_suspended_customer_is_not_told_so(self):
        known = create_customer(tenant=self.site.tenant, customer_type="individual", first_name="Sita", email="sita@example.com")
        Customer.objects.filter(pk=known.pk).update(status="suspended")
        response = self.place(self.site.order(self.proof()))
        self.assertRefused(response, 409, "refused")
        self.assertNotIn("suspended", str(response.data).lower())
        self.assertEqual(self.available(), 5)

    def test_one_person_cannot_hold_the_whole_shop(self):
        proof = self.proof()
        one = {"lines": [{"variant_id": str(self.site.small.public_id), "quantity": 1}], "expected_total": "2360.00"}
        for _ in range(3):
            self.assertEqual(self.place(self.site.order(proof, **one)).status_code, 201)
        self.assertRefused(self.place(self.site.order(proof, **one)), 429, "too_many_waiting")
        self.assertRefused(self.place(self.site.order(self.proof("other@example.com"), **one)), 429, "too_many_waiting")  # same phone


class AfterOrderTests(CheckoutCase):
    def setUp(self):
        super().setUp()
        self.tracking = self.place(self.site.order(self.proof())).data["data"]["id"]
        self.online = OnlineOrder.objects.get()
        self.staff = APIClient()
        self.staff.force_authenticate(self.site.owner)

    def staff_call(self, method, path="", client=None, tenant=None):
        with self.captureOnCommitCallbacks(execute=True):
            return getattr(client or self.staff, method)(f"/api/v1/online-orders/{path}", HTTP_X_TENANT_ID=str((tenant or self.site.tenant).public_id))

    def track(self, site=None):
        return self.client.get(f"{API}/orders/{self.tracking}/", **(site or self.site).headers)

    def tomorrow(self):
        return timezone.now() + timedelta(hours=24, minutes=1)

    def test_accepting_stops_the_clock(self):
        response = self.staff_call("post", f"{self.online.public_id}/accept/")
        self.assertEqual((response.status_code, response.data["data"]["stage"]), (200, "accepted"))
        self.assertIn("confirmed", mail.outbox[-1].subject)
        self.assertEqual(expire_holds(now=self.tomorrow()), 0)
        self.assertEqual((self.available(), self.track().data["data"]["stage"]), (3, "accepted"))
        self.assertEqual(self.staff_call("post", f"{self.online.public_id}/accept/").status_code, 400)

    def test_nobody_accepts_so_the_stock_goes_back(self):
        self.assertEqual(expire_holds(), 0)
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(expire_holds(now=self.tomorrow()), 1)
        self.assertEqual((self.available(), self.track().data["data"]["stage"]), (5, "expired"))
        self.assertIn("not confirmed", mail.outbox[-1].subject)
        self.assertEqual(expire_holds(now=self.tomorrow()), 0)
        self.assertEqual(self.staff_call("post", f"{self.online.public_id}/accept/").status_code, 400)

    def test_declining_puts_the_stock_back(self):
        self.assertEqual(self.staff_call("post", f"{self.online.public_id}/decline/").data["data"]["stage"], "cancelled")
        self.assertEqual(self.available(), 5)
        self.assertEqual(self.staff_call("post", f"{self.online.public_id}/decline/").status_code, 400)

    def test_an_order_cancelled_in_the_erp_is_left_alone(self):
        cancel_sales_order(sales_order=self.online.sales_order)
        self.assertEqual(expire_holds(now=self.tomorrow()), 0)
        self.assertEqual((self.available(), self.track().data["data"]["stage"]), (5, "cancelled"))

    def test_one_broken_order_does_not_stop_the_rest(self):
        from apps.storefront.services import orders

        self.place(self.site.order(self.proof(), lines=[{"variant_id": str(self.site.medium.public_id), "quantity": 2}]))
        real, broken = orders.cancel_sales_order, self.online.sales_order_id

        def cancel(*, sales_order, **kwargs):
            if sales_order.pk == broken:
                raise RuntimeError("boom")
            return real(sales_order=sales_order, **kwargs)

        with patch.object(orders, "cancel_sales_order", cancel):
            self.assertEqual(expire_holds(now=self.tomorrow()), 1)
        self.assertEqual((self.available(), self.available(self.site.medium)), (3, 5))

    def test_tracking_shows_no_personal_details_and_only_in_its_shop(self):
        text = str(self.track().data)
        for private in ("9812345678", "sita", "Sita", "Baluwatar"):
            self.assertNotIn(private, text)
        self.assertEqual(self.track(site=Site()).status_code, 404)

    def test_staff_see_only_their_own_shop_and_need_the_permission(self):
        self.assertEqual(self.staff_call("get", "?waiting=true").data["count"], 1)
        other = Site()
        client = APIClient()
        client.force_authenticate(other.owner)
        self.assertEqual(self.staff_call("get", client=client, tenant=other.tenant).data["count"], 0)
        self.assertEqual(self.staff_call("post", f"{self.online.public_id}/accept/", client=client, tenant=other.tenant).status_code, 404)

        from apps.roles.tests.factories import add_member, make_user

        nobody = make_user()
        add_member(self.site.tenant, nobody)
        client.force_authenticate(nobody)
        self.assertEqual(self.staff_call("get", client=client).status_code, 403)


class RaceTests(TransactionTestCase):
    """Real threads and real commits: the promises only a database can keep."""

    def setUp(self):
        from django.core.management import call_command

        for command in ("seed_rbac", "seed_units"):  # an earlier TransactionTestCase flushes them
            call_command(command, verbosity=0, stdout=open("nul" if __import__("os").name == "nt" else "/dev/null", "w"))
        self.site = Site(stock=1)

    def together(self, bodies):
        gate, results = threading.Barrier(len(bodies)), []

        def run(body):
            try:
                gate.wait(10)
                r = APIClient().post(f"{API}/checkout/place/", body, format="json", **self.site.headers)
                results.append((r.status_code, str(r.data.get("errors", {}).get("code", "")) if r.status_code >= 400 else r.data["data"]["id"]))
            finally:
                connection.close()

        threads = [threading.Thread(target=run, args=(b,)) for b in bodies]
        [t.start() for t in threads]
        [t.join(30) for t in threads]
        return sorted(results)

    def body(self, email, phone):
        from django.core import signing

        from apps.storefront.services.email_codes import PROOF_SALT

        proof = signing.dumps({"s": self.site.store.pk, "e": email}, salt=PROOF_SALT)
        return self.site.order(proof, phone=phone, expected_total="2360.00", lines=[{"variant_id": str(self.site.small.public_id), "quantity": 1}])

    def test_the_last_piece_is_sold_once(self):
        results = self.together([self.body(f"p{i}@example.com", f"981234567{i}") for i in range(5)])
        self.assertEqual([status for status, _ in results], [201, 409, 409, 409, 409])
        self.assertEqual({code for status, code in results if status == 409}, {"check_lines"})
        self.assertEqual(SalesOrder.objects.count(), 1)

    def test_a_double_tap_is_one_order(self):
        body = self.body("p@example.com", "9812345670")
        results = self.together([body] * 4)
        self.assertEqual([status for status, _ in results], [200, 200, 200, 201])
        self.assertEqual(len({order_id for _, order_id in results}), 1)
        self.assertEqual(SalesOrder.objects.count(), 1)
