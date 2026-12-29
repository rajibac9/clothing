import threading
from datetime import timedelta
from decimal import Decimal
from io import StringIO
from unittest.mock import patch

from django.core import mail, signing
from django.core.management import call_command
from django.db import connection
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from apps.accounts.models import User
from apps.roles.tests.factories import add_member, make_user
from apps.inventory.models import InventoryBalance
from apps.payments.models import PaymentMethod
from apps.payments.services import get_or_create_payment, process_payment
from apps.sales.models import SalesOrder
from apps.shipping.models import CourierBranch, Shipment, ShopCourier
from apps.shipping.services import couriers, parcels, places
from apps.storefront.emails import send_order_email
from apps.storefront.models import OnlineOrder
from apps.storefront.services import orders
from apps.storefront.services.email_codes import PROOF_SALT
from apps.storefront.tests.factories import BALUWATAR, FAR, Site

from .fake_courier import FakeCourier

API = "/api/v1"


class Sender:
    """A shop that has a confirmed website order and a courier on this computer."""

    def open_shop(self):
        couriers._tried.clear()
        self.courier = FakeCourier().start()
        self.addCleanup(self.courier.server_close)
        self.addCleanup(self.courier.shutdown)
        override = override_settings(
            COURIERS_LIVE=True, PICKNDROP_BASE_URL=self.courier.url, PICKNDROP_API_KEY="key", PICKNDROP_API_SECRET="secret",
            NCM_BASE_URL=f"{self.courier.url}/api", NCM_API_TOKEN="ncm-token",
        )  # fmt: skip
        override.enable()
        self.addCleanup(override.disable)
        self.site = Site()
        for code in ("pickndrop", "ncm"):
            couriers.refresh_branches(code)
            ShopCourier.objects.create(tenant=self.site.tenant, courier=code, is_active=True, pickup_address="Jhamsikhel", source_branch="TINKUNE")
        self.courier.calls.clear()

    def place(self, email="sita@example.com", accept=True, **changes):
        proof = signing.dumps({"s": self.site.store.pk, "e": email}, salt=PROOF_SALT)
        r = APIClient().post(f"{API}/storefront/checkout/place/", self.site.order(proof, **changes), format="json", **self.site.headers)
        self.assertEqual(r.status_code, 201, r.data)
        online = OnlineOrder.objects.get(public_id=r.data["data"]["id"])
        return orders.accept_order(online=online, actor=self.site.owner) if accept else online

    def call(self, method, path, body=None, user=None, tenant=None):
        client = APIClient()
        client.force_authenticate(user or self.site.owner)
        return getattr(client, method)(f"{API}/{path}", body, format="json", HTTP_X_TENANT_ID=str((tenant or self.site.tenant).public_id))

    def send(self, order, user=None, tenant=None, **changes):
        body = {
            "sales_order": str(order.public_id), "courier": "pickndrop", "branch": "BALUWATAR", "name": "Sita Rai", "phone": "+977 981-2345678",
            "area": "Baluwatar, Kathmandu", "landmark": "the bakery", **changes,
        }  # fmt: skip
        return self.call("post", "shipments/", body, user, tenant)


class ShippingCase(Sender, APITestCase):
    def setUp(self):
        self.open_shop()
        self.online = self.place()
        self.order = self.online.sales_order

    def sent(self, **changes):
        r = self.send(self.order, **changes)
        self.assertEqual(r.status_code, 201, r.data)
        return Shipment.objects.get(public_id=r.data["data"]["id"])

    def assertSays(self, response, status, words):
        self.assertEqual(response.status_code, status, response.data)
        self.assertIn(words, str(response.data))

    def press(self, shipment, action, body=None):
        with self.captureOnCommitCallbacks(execute=True):
            return self.call("post", f"shipments/{shipment.public_id}/{action}/", body)

    def on_hand(self):
        return InventoryBalance.objects.get(item__variant=self.site.small, warehouse=self.site.warehouse).on_hand_quantity


class BookingTests(ShippingCase):
    def test_the_form_is_filled_in_from_the_order(self):
        data = self.call("get", f"shipments/options/?sales_order={self.order.public_id}").data["data"]
        self.assertEqual((data["phone"], data["cod_amount"], data["charged_to_shopper"], data["problem"]), ("9812345678", "4620.00", "100.00", None))
        self.assertEqual((data["area"], data["landmark"]), ("Baluwatar, Kathmandu", "the bakery"))
        best = [(c["courier"], c["suggestions"][0]["name"], c["suggestions"][0]["sure"]) for c in data["couriers"]]
        self.assertEqual(best, [("pickndrop", "BALUWATAR", True), ("ncm", "TINKUNE", True)])

    def test_pick_and_drop_gets_the_servers_own_amount(self):
        shipment = self.sent(cod_amount="1.00", instruction="Call first")
        body = self.courier.booked()[0]
        self.assertEqual((body["codAmount"], body["primaryMobileNo"], body["destinationBranch"]), (4620.0, "9812345678", "BALUWATAR"))
        self.assertEqual((body["vendorTrackingNumber"], body["businessAddress"], body["instruction"]), (shipment.reference, "Jhamsikhel", "Call first"))
        self.assertNotIn("express_delivery", body)
        self.assertEqual((shipment.state, shipment.courier_order_id, shipment.charge), ("booked", "PND-1", Decimal("100.00")))
        self.assertEqual(shipment.tracking_url, "https://pickndropnepal.com/track/PND-1")

    def test_nepal_can_move_books_the_same_way(self):
        shipment = self.sent(courier="ncm", branch="POKHARA")
        body = self.courier.booked()[0]
        self.assertEqual((body["cod_charge"], body["fbranch"], body["branch"], body["address"]), ("4620.00", "TINKUNE", "POKHARA", "Baluwatar, Kathmandu, the bakery"))  # noqa: E501
        self.assertEqual((shipment.state, shipment.courier_order_id, shipment.charge), ("booked", "7000", Decimal("150.00")))

    def test_an_order_is_sent_once(self):
        self.sent()
        self.assertSays(self.send(self.order), 400, "already has a parcel")
        self.assertEqual(len(self.courier.booked()), 1)

    def test_a_clear_no_can_be_tried_again_under_a_new_reference(self):
        self.courier.answer = (200, {"message": {"status": "error", "message": "Vendor not found for the current user."}})
        first = self.sent()
        self.assertEqual(first.state, "failed")
        self.assertIn("not linked our key", first.problem)
        self.courier.answer = None
        second = self.sent()
        self.assertEqual((second.state, second.reference), ("booked", f"{first.reference}-2"))

    def test_a_lost_answer_is_never_tried_again_by_itself(self):
        for answer in ("silence", (502, {}), (200, b"<html>"), (200, {"data": {"status": "success", "data": {}}})):
            Shipment.objects.all().delete()
            self.courier.answer = answer
            shipment = self.sent()
            self.assertEqual(shipment.state, "unsure", answer)
            self.assertSays(self.send(self.order), 400, "already has a parcel")
        self.courier.answer = None
        self.assertEqual(self.press(shipment, "settle", {"courier_order_id": "PND-9"}).data["data"]["state"], "booked")

    def test_a_number_we_already_have_needs_a_look(self):
        self.sent()
        self.courier.orders.clear()  # so it gives out PND-1 again
        r = self.send(self.place("hari@example.com").sales_order)
        self.assertEqual((r.status_code, r.data["data"]["state"], r.data["data"]["courier_order_id"]), (201, "unsure", ""))
        self.assertIn("PND-1", r.data["data"]["problem"])

    def test_a_lost_answer_that_made_nothing_frees_the_order(self):
        self.courier.answer = "silence"
        shipment = self.sent()
        self.courier.answer = None
        self.assertEqual(self.press(shipment, "settle", {}).data["data"]["state"], "failed")
        self.assertEqual(self.sent().state, "booked")

    def test_a_parcel_with_a_lost_answer_is_found_by_our_reference(self):
        self.courier.answer = "lost"
        shipment = self.sent()
        self.assertEqual(shipment.state, "unsure")
        self.assertSays(self.press(shipment, "check"), 400, "did not answer")
        self.courier.answer = None
        r = self.press(shipment, "check").data["data"]
        self.assertEqual((r["state"], r["courier_order_id"], r["charge"], r["courier_status"], r["problem"]), ("booked", "PND-1", "100.00", "Open", ""))
        self.assertEqual(len(self.courier.booked()), 1)

    def test_not_finding_it_never_frees_the_order(self):
        self.courier.answer = "silence"
        shipment = self.sent()
        self.courier.answer = None
        self.assertSays(self.press(shipment, "check"), 400, "nothing under")
        other = (200, {"message": {"status": "success", "data": [{"order_name": "PND-7", "reference_id": "SOMEONE-ELSE", "status": "Open"}]}})
        self.courier.answer = other
        self.assertSays(self.press(shipment, "check"), 400, "nothing under")
        shipment.refresh_from_db()
        self.assertEqual(shipment.state, "unsure")
        self.assertSays(self.send(self.order), 400, "already has a parcel")

    def test_a_server_that_stopped_halfway_leaves_it_unsure(self):
        with patch("apps.shipping.services.parcels.courier_for") as broken:
            broken.return_value.configured.return_value = True
            broken.return_value.needs_source_branch = False
            broken.return_value.book.side_effect = SystemExit
            with self.assertRaises(SystemExit):
                self.sent()
        self.assertEqual(Shipment.objects.get().state, "booking")
        parcels.poll()
        self.assertEqual(Shipment.objects.get().state, "booking")
        parcels.poll(timezone.now() + timedelta(minutes=3))
        self.assertEqual(Shipment.objects.get().state, "unsure")

    def test_what_is_refused_before_the_courier_hears_of_it(self):
        waiting = self.place("hari@example.com", accept=False).sales_order
        self.assertSays(self.send(waiting), 400, "confirm the order first")
        self.assertSays(self.send(self.order, phone="01-5555555"), 400, "Nepali mobile")
        self.assertSays(self.send(self.order, branch="KALUWAPUR"), 400, "no such branch")
        self.assertSays(self.send(self.order, branch="INDIA"), 400, "no such branch")
        self.assertSays(self.send(self.order, landmark=""), 400, "landmark")
        with override_settings(COURIERS_LIVE=False):
            self.assertSays(self.send(self.order), 400, "switched off")
        with override_settings(PICKNDROP_BASE_URL="http://courier.invalid"):  # never over plain http
            self.assertSays(self.send(self.order), 201, "https://")
        ShopCourier.objects.filter(courier="ncm").update(source_branch="")
        self.assertSays(self.send(self.order, courier="ncm", branch="POKHARA"), 400, "start from")
        ShopCourier.objects.filter(courier="pickndrop").update(pickup_address="")
        self.assertSays(self.send(self.order), 400, "where the rider collects")
        ShopCourier.objects.update(is_active=False)
        self.assertSays(self.send(self.order), 400, "not set up")
        self.assertEqual(self.courier.calls, [])

    def test_a_key_they_refuse_says_so_without_showing_it(self):
        with override_settings(PICKNDROP_API_SECRET="wrong-secret"):
            r = self.send(self.order)
        self.assertSays(r, 201, "does not accept our account key")
        self.assertNotIn("wrong-secret", str(r.data))


class JourneyTests(ShippingCase):
    def test_handing_over_takes_the_stock_and_tells_the_shopper(self):
        shipment = self.sent()
        before = self.on_hand()
        mail.outbox.clear()
        self.assertEqual(self.press(shipment, "hand-over").data["data"]["state"], "moving")
        self.order.refresh_from_db()
        self.assertEqual((self.order.status, before - self.on_hand()), ("fulfilled", 2))
        self.assertIn("on its way", mail.outbox[0].subject)
        self.assertIn("https://pickndropnepal.com/track/PND-1", mail.outbox[0].body)
        self.assertIn("keep NPR 4620.00 ready", mail.outbox[0].body)
        self.assertSays(self.press(shipment, "hand-over"), 400, "on the way")
        self.assertEqual(before - self.on_hand(), 2)
        page = APIClient().get(f"{API}/storefront/orders/{self.online.public_id}/", **self.site.headers).data["data"]
        self.assertEqual(page["tracking"], {"courier": "Pick & Drop", "url": "https://pickndropnepal.com/track/PND-1", "state": "moving"})
        self.assertNotIn("9812345678", str(page))

    def test_the_worker_hands_over_what_nobody_pressed_and_ends_at_delivered(self):
        shipment = self.sent(courier="ncm", branch="POKHARA")
        soon = timezone.now() + timedelta(hours=1)
        self.courier.orders["7000"] = "Dispatched"
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual((parcels.poll(), parcels.poll(soon)), (0, 1))
        shipment.refresh_from_db()
        self.order.refresh_from_db()
        self.assertEqual((shipment.state, shipment.courier_status, self.order.status), ("moving", "Dispatched", "fulfilled"))
        self.courier.orders["7000"] = "Delivered"
        parcels.poll(soon + timedelta(hours=1))
        shipment.refresh_from_db()
        self.assertEqual((shipment.state, shipment.next_check_at), ("delivered", None))
        self.assertIsNotNone(shipment.delivered_at)
        self.courier.calls.clear()
        parcels.poll(soon + timedelta(days=2))
        self.assertEqual(self.courier.calls, [])

    def test_words_we_do_not_know_are_shown_and_change_nothing(self):
        shipment = self.sent()
        self.courier.orders["PND-1"] = "Sorting at hub"
        r = self.press(shipment, "check")
        self.assertEqual((r.data["data"]["state"], r.data["data"]["courier_status"]), ("booked", "Sorting at hub"))

    def test_a_courier_that_is_down_is_asked_once_a_round(self):
        for i in range(3):
            self.assertEqual(self.send(self.place(f"p{i}@example.com").sales_order).status_code, 201) if i < 1 else None
        self.sent()
        self.courier.calls.clear()
        self.courier.answer = (503, {})
        later = timezone.now() + timedelta(hours=1)
        parcels.poll(later)
        parcels.poll(later)
        self.assertEqual(len(self.courier.calls), 1)
        self.courier.answer = None
        self.assertEqual(parcels.poll(later + timedelta(hours=1)), 2)

    def test_the_courier_has_it_so_the_order_can_not_be_cancelled_here_first(self):
        shipment = self.sent()
        self.assertSays(self.call("post", f"online-orders/{self.online.public_id}/decline/"), 400, "Cancel the parcel first")
        self.assertEqual(self.press(shipment, "cancelled").data["data"]["state"], "cancelled")
        self.assertEqual(self.call("post", f"online-orders/{self.online.public_id}/decline/").status_code, 200)
        self.assertEqual(SalesOrder.objects.get(pk=self.order.pk).status, "cancelled")

    def test_cancelling_a_parcel_cancels_it_with_them(self):
        shipment = self.sent()
        self.courier.answer = "silence"
        self.assertSays(self.press(shipment, "cancelled"), 400, "may be cancelled or not")
        self.courier.answer = None
        with override_settings(COURIERS_LIVE=False):
            self.assertSays(self.press(shipment, "cancelled"), 400, "switched off")
        self.courier.orders["PND-1"] = "Out for delivery"
        self.assertSays(self.press(shipment, "cancelled"), 400, "Only open orders")
        shipment.refresh_from_db()
        self.assertEqual(shipment.state, "booked")
        self.courier.orders["PND-1"] = "Open"
        r = self.press(shipment, "cancelled").data["data"]
        self.assertEqual((r["state"], r["cancels"], self.courier.orders["PND-1"]), ("cancelled", True, "Cancelled"))

    def test_one_already_cancelled_with_them_is_cancelled_here(self):
        shipment = self.sent()
        self.courier.orders["PND-1"] = "Cancelled"
        self.assertEqual(self.press(shipment, "cancelled").data["data"]["state"], "cancelled")

    def test_nepal_can_move_is_cancelled_by_staff(self):
        shipment = self.sent(courier="ncm", branch="POKHARA")
        self.courier.calls.clear()
        r = self.press(shipment, "cancelled").data["data"]
        self.assertEqual((r["state"], r["cancels"], r["finds"], self.courier.calls), ("cancelled", False, False, []))

    def test_the_to_send_list(self):
        self.place("hari@example.com", accept=False)

        def numbers():
            return [o["order_number"] for o in self.call("get", "online-orders/?to_send=true").data["results"]]

        self.assertEqual(numbers(), [self.order.order_number])
        shipment = self.sent()
        self.assertEqual(numbers(), [self.order.order_number])
        row = self.call("get", "online-orders/?to_send=true").data["results"][0]["parcel"]
        self.assertEqual((row["state"], row["courier_name"]), ("booked", "Pick & Drop"))
        self.press(shipment, "hand-over")
        self.assertEqual(numbers(), [])

    def test_an_area_without_cash_at_the_door_is_paid_for_before_it_is_sent(self):
        mail.outbox.clear()
        with self.captureOnCommitCallbacks(execute=True):
            online = self.place("hari@example.com", address=FAR, payment_method="advance", expected_total="4720.00")
        self.assertIn("tell you how to pay", mail.outbox[0].body)
        self.assertIn("say how to pay", mail.outbox[1].body)
        self.assertIn("as soon as your payment has arrived", mail.outbox[2].body)
        order = online.sales_order
        self.assertSays(self.send(order), 400, "pays before it is sent")
        payment = get_or_create_payment(tenant=self.site.tenant, sales_order=order)
        cash = PaymentMethod.objects.get(tenant=None, code="CASH")
        process_payment(payment=payment, payment_method=cash, amount=Decimal("4000"), created_by=self.site.owner)
        self.assertSays(self.send(order), 400, "pays before it is sent")
        online.refresh_from_db()
        send_order_email(online, "cancelled")
        self.assertIn("The shop returns what you paid.", mail.outbox[-1].body)
        process_payment(payment=payment, payment_method=cash, amount=Decimal("720"), created_by=self.site.owner)
        self.assertEqual(self.send(order).data["data"]["cod_amount"], "0.00")
        self.assertEqual(self.courier.booked()[0]["codAmount"], 0.0)
        page = APIClient().get(f"{API}/storefront/orders/{online.public_id}/", **self.site.headers).data["data"]
        self.assertEqual((page["paymentMethod"], page["paid"]), ("advance", True))
        self.assertTrue(self.call("get", f"online-orders/{online.public_id}/").data["data"]["paid"])


class CourierTests(ShippingCase):
    def test_branches_are_kept_and_the_missing_ones_go(self):
        CourierBranch.objects.create(courier="pickndrop", name="GONE", district="Kathmandu", synced_at=timezone.now())
        r = self.call("get", "couriers/pickndrop/branches/").data["data"]["branches"]
        self.assertEqual([b["name"] for b in r], ["BALUWATAR", "BHARATPUR", "GONE", "KIRTIPUR", "PATAN"])
        self.assertEqual(couriers.refresh_old_branches(), 0)
        self.assertEqual(couriers.refresh_old_branches(timezone.now() + timedelta(hours=25)), 8)
        self.assertFalse(CourierBranch.objects.get(name="GONE").is_active)

    def test_a_suddenly_short_list_is_not_believed(self):
        self.courier.answer = (200, {"message": {"data": {"branches": [{"name": "KIRTIPUR", "district": "Kathmandu", "status": "Active"}]}}})
        self.assertEqual(couriers.refresh_old_branches(timezone.now() + timedelta(hours=25)), 0)
        self.assertTrue(CourierBranch.objects.get(courier="pickndrop", name="BALUWATAR").is_active)

    def test_suggestions(self):
        def names(**address):
            return [(b["name"], b["sure"]) for b in places.suggest("pickndrop", address)]

        self.assertEqual(names(district="Kathmandu", municipality="Kirtipur Municipality"), [("KIRTIPUR", False), ("BALUWATAR", False)])
        self.assertEqual(names(district="chitawan", tole="Narayangadh"), [("BHARATPUR", True)])
        self.assertEqual((names(district="Humla"), names()), ([], []))
        self.assertEqual(places.district_key("Western Rukum"), places.district_key("Rukum West"))
        kept = CourierBranch.objects.get(courier="pickndrop", name="BALUWATAR")
        self.assertEqual(kept.fee, 100)  # a refresh keeps the price we know: their list has none
        self.assertEqual(places.suggest("pickndrop", {"district": "Kathmandu", "branch": "KIRTIPUR", "tole": "Baluwatar"})[0]["why"], "the shopper chose it")

    def test_the_rider_gets_the_shoppers_pin(self):
        order = self.place("hari@example.com", address={**BALUWATAR, "latitude": "27.725", "longitude": "85.33"}).sales_order
        options = self.call("get", f"shipments/options/?sales_order={order.public_id}").data["data"]
        self.assertEqual(options["pin"], {"latitude": "27.725000", "longitude": "85.330000"})
        self.assertEqual(options["instruction"], "Map: https://www.google.com/maps?q=27.725000,85.330000")
        self.assertEqual(options["couriers"][0]["suggestions"][0] | {"usual_fee": None}, {"name": "BALUWATAR", "why": "the shopper chose it", "sure": True, "usual_fee": None})
        self.send(order, instruction=options["instruction"])
        sent = self.courier.booked()[0]
        self.assertEqual((sent["customerLatitude"], sent["customerLongitude"], sent["instruction"]), ("27.725000", "85.330000", options["instruction"]))
        self.send(self.order)
        self.assertNotIn("customerLatitude", self.courier.booked()[1])  # nobody pinned that one

    def test_a_pickup_is_asked_for_once_an_hour(self):
        r = self.call("post", "couriers/pickndrop/pickup/")
        self.assertEqual((r.status_code, r.data["message"]), (200, "Pickup asked for."))
        self.assertSays(self.call("post", "couriers/pickndrop/pickup/"), 400, "within the last hour")
        self.assertEqual([body for path, body in self.courier.calls if "pickup" in path], [{"vendor_address": "Jhamsikhel"}])

    def test_only_the_platform_switches_a_courier_on(self):
        self.assertSays(self.call("patch", "couriers/ncm/", {"is_active": False}), 400, "platform admin")
        self.assertEqual(self.call("patch", "couriers/ncm/", {"pickup_address": "Patan"}).data["data"]["pickup_address"], "Patan")
        self.assertSays(self.call("patch", "couriers/ncm/", {"source_branch": "Atlantis"}), 400, "no such branch")
        self.assertEqual(self.call("patch", "couriers/ncm/", {"source_branch": "pokhara"}).data["data"]["source_branch"], "POKHARA")
        self.assertEqual(self.call("patch", "couriers/dhl/", {}).status_code, 404)
        admin = User.objects.create_superuser(email="platform@example.com", password="x-long-password-1")
        r = self.call("patch", "couriers/ncm/", {"is_active": False}, user=admin)
        self.assertEqual((r.status_code, r.data["data"]["is_active"]), (200, False))
        shown = self.call("get", "couriers/").data["data"]
        self.assertEqual([(c["courier"], c["configured"], c["is_active"]) for c in shown["couriers"]], [("pickndrop", True, True), ("ncm", True, False)])
        self.assertNotIn("secret", str(shown))

    def test_the_platform_picks_the_pickup_address_from_their_list(self):
        admin = User.objects.create_superuser(email="platform@example.com", password="x-long-password-1")
        self.assertEqual(self.call("get", "platform/couriers/pickndrop/addresses/").status_code, 403)
        listed = self.call("get", "platform/couriers/pickndrop/addresses/", user=admin).data["data"]["addresses"]
        self.assertEqual(listed, ["Jhamsikhel", "Kalo Dhaago, Jhamsikhel Road", "Patan"])
        self.assertEqual(self.call("get", "platform/couriers/ncm/addresses/", user=admin).data["data"]["addresses"], [])
        self.assertSays(self.call("patch", "couriers/pickndrop/", {"pickup_address": "Patan"}), 400, "platform admin")
        self.assertEqual(self.call("patch", "couriers/pickndrop/", {"pickup_address": "Jhamsikhel"}).status_code, 200)  # as it was
        self.assertSays(self.call("patch", "couriers/pickndrop/", {"pickup_address": "patan"}, user=admin), 400, "no such pickup")
        r = self.call("patch", "couriers/pickndrop/", {"pickup_address": "Patan"}, user=admin)
        self.assertEqual((r.data["data"]["pickup_address"], r.data["data"]["lists_addresses"]), ("Patan", True))
        self.sent()
        self.assertEqual(self.courier.booked()[0]["businessAddress"], "Patan")

    def test_another_shop_or_a_stranger_gets_nothing(self):
        shipment, other, nobody = self.sent(), Site(), make_user()
        self.assertEqual(self.send(self.order, user=other.owner, tenant=other.tenant).status_code, 404)
        self.assertEqual(self.call("get", f"shipments/{shipment.public_id}/", user=other.owner, tenant=other.tenant).status_code, 404)
        self.assertEqual(self.call("get", "shipments/", user=other.owner, tenant=other.tenant).data["results"], [])
        self.assertFalse(any(c["is_active"] for c in self.call("get", "couriers/", user=other.owner, tenant=other.tenant).data["data"]["couriers"]))
        add_member(self.site.tenant, nobody)
        for method, path in (
            ("post", "shipments/"), ("get", "shipments/"), ("get", "shipments/options/"), ("get", "couriers/"), ("patch", "couriers/ncm/"),
            ("post", "couriers/ncm/pickup/"), *(("post", f"shipments/{shipment.public_id}/{a}/") for a in ("check", "hand-over", "settle", "cancelled")),
        ):  # fmt: skip
            self.assertEqual(self.call(method, path, {}, user=nobody).status_code, 403, path)

    def test_the_worker_does_both_jobs(self):
        self.sent()
        CourierBranch.objects.update(synced_at=timezone.now() - timedelta(days=2))
        Shipment.objects.update(next_check_at=timezone.now())
        out = StringIO()
        call_command("storefront_worker", "--once", stdout=out)
        self.assertIn("parcels checked: 1", out.getvalue())
        self.assertIn("courier branches read: 8", out.getvalue())


class RaceTests(Sender, TransactionTestCase):
    def setUp(self):
        for command in ("seed_rbac", "seed_units"):
            call_command(command, verbosity=0, stdout=StringIO())
        self.open_shop()

    def test_two_settings_saved_at_once_are_both_kept(self):
        admin = User.objects.create_superuser(email="platform@example.com", password="x-long-password-1")

        def change(body, gate):
            try:
                gate.wait(10)
                self.call("patch", "couriers/ncm/", body, user=admin)
            finally:
                connection.close()

        for i in range(15):
            ShopCourier.objects.filter(courier="ncm").update(is_active=False, source_branch="TINKUNE")
            gate = threading.Barrier(2)
            threads = [threading.Thread(target=change, args=(b, gate)) for b in ({"is_active": True}, {"source_branch": "POKHARA"})]
            [t.start() for t in threads]
            [t.join(30) for t in threads]
            row = ShopCourier.objects.get(tenant=self.site.tenant, courier="ncm")
            self.assertEqual((row.is_active, row.source_branch), (True, "POKHARA"), f"round {i}")

    def test_two_people_pressing_send_book_one_parcel(self):
        order = self.place().sales_order
        gate, results = threading.Barrier(4), []

        def run():
            try:
                gate.wait(10)
                results.append(self.send(order).status_code)
            finally:
                connection.close()

        threads = [threading.Thread(target=run) for _ in range(4)]
        [t.start() for t in threads]
        [t.join(30) for t in threads]
        self.assertEqual(sorted(results), [201, 400, 400, 400])
        self.assertEqual(len(self.courier.booked()), 1)
