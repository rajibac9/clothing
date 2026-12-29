from datetime import timedelta
from decimal import Decimal

from django.core import mail, signing
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from apps.payments.models import Payment, PaymentMethod
from apps.payments.providers import fonepay
from apps.payments.services import get_or_create_payment, process_payment
from apps.payments.tests.fake_fonepay import ACCOUNT, FakeFonepay
from apps.shipping.services import parcels
from apps.storefront.models import OnlineOrder, QrPayment
from apps.storefront.services import online_pay, orders
from apps.storefront.services.email_codes import PROOF_SALT

from .factories import FAR, Site

API = "/api/v1"
TOTAL, FEE = "4620.00", "100.00"


class QrCase(APITestCase):
    def setUp(self):
        self.site = Site()
        self.bank = FakeFonepay().start()
        self.addCleanup(self.bank.server_close)
        self.addCleanup(self.bank.shutdown)
        override = override_settings(FONEPAY_ACCOUNTS={str(self.site.tenant.public_id): ACCOUNT}, FONEPAY_BASE_URL=self.bank.url)
        override.enable()
        self.addCleanup(override.disable)
        self.choose(online=True, advance="none")

    def choose(self, **payments):
        return self.staff("patch", "settings/website/", {"payments": payments})

    def staff(self, method, path, body=None):
        client = APIClient()
        client.force_authenticate(self.site.owner)
        with self.captureOnCommitCallbacks(execute=True):
            return getattr(client, method)(f"{API}/{path}", body, format="json", HTTP_X_TENANT_ID=str(self.site.tenant.public_id))

    def site_call(self, method, path, body=None):
        with self.captureOnCommitCallbacks(execute=True):
            return getattr(APIClient(), method)(f"{API}/storefront/{path}", body, format="json", **self.site.headers)

    def ways(self, branch="BALUWATAR"):
        body = {"lines": [{"variant_id": str(self.site.small.public_id), "quantity": 2}], "branch": branch}
        rows = self.site_call("post", "checkout/quote/", body).data["data"]["paymentMethods"]
        return {m["code"]: m["payNow"] for m in rows if m["available"]}

    def place(self, method="fonepay", pay_now=TOTAL, email="sita@example.com", status=201, **changes):
        proof = signing.dumps({"s": self.site.store.pk, "e": email}, salt=PROOF_SALT)
        mail.outbox.clear()
        r = self.site_call("post", "checkout/place/", self.site.order(proof, payment_method=method, expected_pay_now=pay_now, **changes))
        self.assertEqual(r.status_code, status, r.data)
        return OnlineOrder.objects.get(public_id=r.data["data"]["id"]) if status == 201 else r

    def code(self, online):
        return self.site_call("post", f"orders/{online.public_id}/pay/")

    def look(self, online):
        QrPayment.objects.filter(next_check_at__isnull=False).update(next_check_at=timezone.now())
        return self.site_call("get", f"orders/{online.public_id}/pay/").data["data"]

    def pay(self, online):
        self.assertEqual(self.code(online).status_code, 200)
        self.bank.paid.add(online.qr_payments.latest("pk").prn)

    def later(self, online, **how_long):
        """The clock moves on, for the order and its codes."""
        gone = timedelta(**how_long)
        for row in [online, *online.qr_payments.all()]:
            fields = [f for f in ("hold_expires_at", "expires_at", "next_check_at") if getattr(row, f, None)]
            row.refresh_from_db()
            type(row).objects.filter(pk=row.pk).update(created_at=row.created_at - gone, **{f: getattr(row, f) - gone for f in fields})

    def subjects(self):
        return [m.subject for m in mail.outbox]


class PayAllTests(QrCase):
    def test_paid_and_then_an_order_like_any_other(self):
        self.assertEqual(self.ways(), {"cod": "0.00", "fonepay": TOTAL})
        online = self.place()
        self.assertEqual((online.stage, self.subjects()), ("unpaid", []))
        self.assertLess(online.hold_expires_at, timezone.now() + timedelta(minutes=16))
        code = self.code(online).data["data"]
        self.assertEqual((code["amount"], list(self.bank.codes.values())), (TOTAL, ["4620"]))
        self.assertTrue(code["path"].startswith("M4 4h7v1h-7z"))
        seen = self.look(online)
        self.assertEqual((seen["stage"], seen["payNow"], seen["paid"]), ("unpaid", TOTAL, False))

        self.bank.paid.add(online.qr_payments.get().prn)
        seen = self.look(online)
        self.assertEqual((seen["stage"], seen["payNow"], seen["paid"], seen["leftToPay"], seen["confirmBy"]), ("received", None, True, "0.00", None))
        self.assertEqual(len(self.subjects()), 2)
        self.assertIn("Your payment of NPR 4620.00 has arrived", mail.outbox[0].body)
        payment = Payment.objects.get(sales_order=online.sales_order)
        self.assertEqual((payment.status, payment.transactions.get().internal_reference), ("paid", "Fonepay 4711"))
        self.look(online)
        self.assertEqual(payment.transactions.count(), 1)

        orders.accept_order(online=online, actor=self.site.owner)
        order = type(online.sales_order).objects.get(pk=online.sales_order_id)
        self.assertEqual((parcels.why_not_sendable(order), parcels.cash_to_collect(order)), (None, Decimal("0.00")))

    def test_the_same_code_is_shown_until_it_runs_out(self):
        online = self.place()
        first, again = self.code(online).data["data"], self.code(online).data["data"]
        self.assertEqual((first["path"], online.qr_payments.count()), (again["path"], 1))
        self.later(online, minutes=6)
        self.assertNotEqual(self.code(online).data["data"]["path"], first["path"])
        self.assertEqual(OnlineOrder.objects.count(), 1)

    def test_an_order_nobody_pays_gives_its_stock_back_in_silence(self):
        online = self.place()
        self.code(online)
        self.later(online, minutes=20)
        self.assertEqual(orders.expire_holds(), 1)
        online.refresh_from_db()
        self.assertEqual((online.stage, self.subjects()), ("expired", []))
        self.assertEqual(self.code(online).status_code, 409)

    def test_the_last_look_before_the_clock_cancels(self):
        online = self.place()
        self.pay(online)
        self.later(online, minutes=20)
        self.assertEqual(orders.expire_holds(), 0)
        online.refresh_from_db()
        self.assertEqual((online.stage, online.paid), ("received", True))
        self.later(online, days=3)
        self.assertEqual((orders.expire_holds(), OnlineOrder.objects.get().stage), (0, "received"))

    def test_when_fonepay_is_silent_the_order_waits_a_little(self):
        online = self.place()
        self.code(online)
        self.bank.down = True
        self.assertEqual(self.code(self.place(email="hari@example.com", lines=[{"variant_id": str(self.site.medium.public_id), "quantity": 2}])).status_code, 503)
        self.assertEqual(self.look(online)["stage"], "unpaid")
        self.later(online, minutes=20)
        orders.expire_holds()
        online.refresh_from_db()
        self.assertEqual(online.stage, "unpaid" if online.hold_expires_at + timedelta(minutes=10) > timezone.now() else "expired")
        self.later(online, minutes=20)
        orders.expire_holds()
        online.refresh_from_db()
        self.assertEqual(online.stage, "expired")

    def test_money_that_comes_too_late_is_kept_track_of(self):
        online = self.place()
        self.code(online)
        self.later(online, minutes=20)
        orders.expire_holds()
        self.bank.paid.add(online.qr_payments.get().prn)
        QrPayment.objects.update(next_check_at=timezone.now())
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(online_pay.poll(), 1)
        self.assertEqual(self.subjects(), [f"Send money back: website order {online.sales_order.order_number}"])
        rows = self.staff("get", "online-orders/?to_return=true").data["results"]
        self.assertEqual([(r["stage"], r["to_return"]) for r in rows], [("expired", TOTAL)])

    def test_two_codes_both_paid(self):
        online = self.place()
        self.pay(online)
        self.later(online, minutes=6)
        self.pay(online)
        self.look(online)
        self.assertEqual((sorted(q.paid_twice for q in online.qr_payments.all()), online.sales_order.payment.amount_paid), ([0, Decimal(TOTAL)], Decimal(TOTAL)))
        self.assertIn("Send money back", " ".join(self.subjects()))

    def test_fonepay_is_not_asked_more_than_it_needs(self):
        online = self.place()
        self.code(online)
        self.look(online)
        for _ in range(3):
            self.site_call("get", f"orders/{online.public_id}/pay/")
        self.assertEqual(self.bank.asked, 1)

    def test_staff_cannot_send_or_accept_it_unpaid(self):
        online = self.place()
        r = self.staff("post", f"online-orders/{online.public_id}/accept/")
        self.assertEqual((r.status_code, "not paid yet" in str(r.data)), (400, True))
        self.assertEqual(parcels.why_not_sendable(online.sales_order), "The shopper has not paid yet.")
        self.assertEqual([self.staff("get", f"online-orders/?{q}=true").data["count"] for q in ("waiting", "unpaid")], [0, 1])

    def test_a_payment_staff_recorded_counts_too(self):
        online = self.place()
        cash, _ = PaymentMethod.objects.get_or_create(code="CASH", tenant=None, defaults={"name": "Cash", "method_type": "cash"})
        process_payment(payment=get_or_create_payment(tenant=self.site.tenant, sales_order=online.sales_order), payment_method=cash, amount=Decimal(TOTAL))
        self.assertEqual(OnlineOrder.objects.get().stage, "received")
        self.later(online, minutes=20)
        self.assertEqual((orders.expire_holds(), OnlineOrder.objects.get().stage), (0, "received"))

    def test_another_shop_cannot_see_or_pay_it(self):
        online = self.place()
        other = Site()
        for method in ("get", "post"):
            r = getattr(APIClient(), method)(f"{API}/storefront/orders/{online.public_id}/pay/", format="json", **other.headers)
            self.assertEqual(r.status_code, 404)


class DeliveryFirstTests(QrCase):
    def setUp(self):
        super().setUp()
        self.assertEqual(self.choose(online=True, advance="delivery").status_code, 200)

    def test_the_fee_first_and_the_rest_to_the_rider(self):
        self.assertEqual(self.ways(), {"cod": FEE, "fonepay": TOTAL})
        online = self.place("cod", FEE)
        self.assertEqual(online.stage, "unpaid")
        self.pay(online)
        seen = self.look(online)
        self.assertEqual((seen["stage"], seen["paid"], seen["paidSoFar"], seen["leftToPay"]), ("received", False, FEE, "4520.00"))
        self.assertIn("Paid: NPR 100.00\nStill to pay: NPR 4520.00", mail.outbox[0].body)
        self.assertEqual(orders.accept_order(online=online, actor=self.site.owner).stage, "accepted")
        order = type(online.sales_order).objects.get(pk=online.sales_order_id)
        self.assertEqual((parcels.why_not_sendable(order), parcels.cash_to_collect(order)), (None, Decimal("4520.00")))

    def test_the_shopper_agrees_to_it_first(self):
        r = self.place("cod", "0", status=409)
        self.assertIn("How this shop is paid just changed", str(r.data))

    def test_far_away_everything_is_paid_first(self):
        self.assertEqual(self.ways("BHARATPUR"), {"fonepay": "4720.00"})
        self.assertEqual(self.place("fonepay", "4720.00", address=FAR, expected_total="4720.00").pay_now, Decimal("4720"))

    def test_a_declined_order_says_what_to_give_back(self):
        online = self.place("cod", FEE)
        self.pay(online)
        self.look(online)
        self.staff("post", f"online-orders/{online.public_id}/decline/")
        self.assertIn("The shop returns what you paid", mail.outbox[-1].body)
        self.assertEqual(self.staff("get", "online-orders/?to_return=true").data["results"][0]["to_return"], FEE)


class SettingTests(QrCase):
    def test_only_a_shop_with_an_account_can_switch_it_on(self):
        self.assertTrue(self.staff("get", "settings/website/").data["data"]["fonepay_ready"])
        self.assertEqual(self.choose(online=False, advance="delivery").status_code, 400)
        with override_settings(FONEPAY_ACCOUNTS={}):
            self.assertFalse(self.staff("get", "settings/website/").data["data"]["fonepay_ready"])
            self.assertIn("no Fonepay merchant account", str(self.choose(online=True, advance="none").data))
            self.assertEqual(self.ways(), {"cod": "0.00"})
        self.choose(online=False, advance="none")
        self.assertEqual((self.ways(), self.ways("BHARATPUR")), ({"cod": "0.00"}, {"advance": "0.00"}))

    def test_a_wrong_key_is_an_error_not_a_payment(self):
        wrong = fonepay.Account(**{**ACCOUNT, "secret": "other"})
        with self.assertRaisesMessage(fonepay.FonepayError, "Data Validation Failed"):
            fonepay.is_paid(wrong, prn="x")
        self.assertNotIn("other", repr(wrong))

    def test_the_published_example_signature(self):
        """From the write-up we follow: the order of the fields, joined by commas."""
        right = fonepay.make_qr(fonepay.Account(**ACCOUNT), prn="p1", amount=Decimal("99.50"), remarks1="a", remarks2="b")
        self.assertIn("p1", right)
        self.assertEqual(self.bank.codes["p1"], "99.50")
