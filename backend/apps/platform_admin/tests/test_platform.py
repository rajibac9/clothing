import re
from datetime import timedelta
from io import StringIO
from unittest.mock import patch

from django.core import mail
from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.branches.models import Branch
from apps.products.models import AttributeDefinition, Category
from apps.settings.models import Store, StoreAPICredential
from apps.shipping.tests.test_shipping import ShippingCase
from apps.storefront.models import OnlineOrder
from apps.storefront.serializers import PlaceOrderSerializer
from apps.storefront.services import orders
from apps.storefront.services.shop import Shop
from apps.storefront.tests.factories import Site
from apps.tenants.models import Tenant
from apps.warehouses.models import Warehouse

from ..models import PlatformEvent

API = "/api/v1"
NEW = {"name": " Himal\nThreads ", "city": "Pokhara", "owner": {"email": "Rita@Himal.test", "first_name": "Rita", "phone": "9800000001"}}


class Case(ShippingCase):
    def setUp(self):
        self.open_shop()
        call_command("seed_rbac", stdout=StringIO())
        self.root = User.objects.create_superuser(email="root@example.com", password="x-Long-pass-1", first_name="Udaya")
        self.shop_id = str(self.site.tenant.public_id)

    def ask(self, method, path, body=None, user=None, **headers):
        client = APIClient()
        client.force_authenticate(user or self.root)
        return getattr(client, method)(f"{API}/{path}", body, format="json", **headers)

    def add(self, **changes):
        r = self.ask("post", "platform/shops/", {**NEW, **changes})
        self.assertEqual(r.status_code, 201, r.data)
        return Tenant.objects.get(public_id=r.data["data"]["id"]), r.data["data"]

    def events(self, tenant=None):
        return list(PlatformEvent.objects.filter(tenant=tenant or self.site.tenant).order_by("pk").values_list("kind", flat=True))


class WhoMayTests(Case):
    def test_an_owner_reaches_none_of_it(self):
        for method, path in (
            ("get", "platform/overview/"),
            ("get", "platform/shops/"),
            ("post", "platform/shops/"),
            ("get", f"platform/shops/{self.shop_id}/"),
            ("post", f"platform/shops/{self.shop_id}/status/"),
            ("post", f"platform/shops/{self.shop_id}/owners/"),
            ("get", f"platform/shops/{self.shop_id}/events/"),
            ("patch", f"platform/shops/{self.shop_id}/couriers/ncm/"),
            ("get", "platform/couriers/pickndrop/addresses/"),
        ):
            self.assertEqual(self.ask(method, path, {}, user=self.site.owner).status_code, 403, path)
            self.assertEqual(getattr(APIClient(), method)(f"{API}/{path}").status_code, 401, path)

    def test_the_app_learns_which_screens_to_open_with(self):
        self.assertIs(self.ask("get", "auth/me/").data["data"]["is_platform_admin"], True)
        self.assertIs(self.ask("get", "auth/me/", user=self.site.owner).data["data"]["is_platform_admin"], False)


class NewShopTests(Case):
    def link(self):
        return re.search(r"token=(\S+)", mail.outbox[-1].body).group(1)

    def test_a_new_owner_gets_a_link_and_a_shop_ready_to_work_in(self):
        tenant, shown = self.add()
        self.assertEqual((tenant.name, tenant.status, tenant.currency, tenant.timezone), ("Himal Threads", "trial", "NPR", "Asia/Kathmandu"))
        self.assertIs(shown["told"], True)
        self.assertEqual(mail.outbox[-1].to, ["rita@himal.test"])
        self.assertIn("Himal Threads", mail.outbox[-1].subject)
        self.assertEqual(shown["owners"][0]["has_password"], False)
        self.assertEqual(Branch.objects.get(business__tenant=tenant, is_default=True).city, "Pokhara")
        self.assertTrue(Warehouse.objects.filter(business__tenant=tenant, is_default=True).exists())
        self.assertTrue(Category.objects.filter(tenant=tenant).exists() and AttributeDefinition.objects.filter(tenant=tenant, code="size").exists())
        self.assertEqual(self.events(tenant), ["created"])

        user, link = User.objects.get(email="rita@himal.test"), self.link()
        self.assertFalse(user.has_usable_password() or user.is_email_verified)
        choose = lambda: APIClient().post(f"{API}/auth/password/reset/", {"token": link, "new_password": "Pashmina-77-x"}, format="json")  # noqa: E731
        self.assertEqual(choose().status_code, 200)
        self.assertEqual(choose().status_code, 400)  # once
        user.refresh_from_db()
        self.assertTrue(user.is_email_verified)
        r = APIClient().post(f"{API}/auth/login/", {"email": "rita@himal.test", "password": "Pashmina-77-x"}, format="json")
        self.assertEqual(r.status_code, 200)

        mine = self.ask("get", "tenants/current/", user=user, HTTP_X_TENANT_ID=str(tenant.public_id)).data["data"]
        self.assertIn("products.product.create", mine["permissions"])
        self.assertEqual([t["name"] for t in self.ask("get", "tenants/", user=user).data["results"]], ["Himal Threads"])
        self.assertEqual(self.ask("get", "sales-orders/", user=user, HTTP_X_TENANT_ID=self.shop_id).status_code, 404)

    def test_the_link_works_for_days_and_then_no_longer(self):
        self.add()
        link = self.link()
        with patch("django.core.signing.time.time", return_value=(timezone.now() + timedelta(days=8)).timestamp()):
            self.assertEqual(APIClient().post(f"{API}/auth/password/reset/", {"token": link, "new_password": "Pashmina-77-x"}, format="json").status_code, 400)
        with patch("django.core.signing.time.time", return_value=(timezone.now() + timedelta(days=6)).timestamp()):
            self.assertEqual(APIClient().post(f"{API}/auth/password/reset/", {"token": link, "new_password": "Pashmina-77-x"}, format="json").status_code, 200)

    def test_an_owner_we_know_keeps_the_password_they_have(self):
        User.objects.filter(pk=self.site.owner.pk).update(email_verified_at=timezone.now())
        tenant, _ = self.add(owner={"email": self.site.owner.email})
        self.assertNotIn("token=", mail.outbox[-1].body)
        self.assertEqual(self.ask("get", "tenants/", user=self.site.owner).data["count"], 2)
        self.assertEqual(tenant.memberships.count(), 1)  # not whoever typed it in

    def test_a_shop_is_not_given_to_an_address_nobody_proved(self):
        User.objects.create_user(email="rita@himal.test", password="somebody-else-1")
        before = Tenant.objects.count()
        r = self.ask("post", "platform/shops/", NEW)
        self.assertEqual(r.status_code, 400)
        self.assertIn("never confirmed", str(r.data))
        self.assertEqual((Tenant.objects.count(), len(mail.outbox)), (before, 0))

    def test_a_mail_server_that_is_down_is_said_and_the_link_sent_again(self):
        with patch("apps.platform_admin.emails.send_mail", side_effect=OSError("no route")), self.assertLogs("erpfornepal.platform", "ERROR"):
            tenant, shown = self.add()
        self.assertIs(shown["told"], False)
        again = self.ask("post", f"platform/shops/{tenant.public_id}/owners/", {"email": "rita@himal.test"})
        self.assertEqual((again.status_code, again.data["data"]["told"], len(mail.outbox)), (200, True, 1))
        self.assertEqual(self.events(tenant), ["created", "invited"])

    def test_one_more_owner(self):
        r = self.ask("post", f"platform/shops/{self.shop_id}/owners/", {"email": "sister@shop.test", "first_name": "Maya"})
        self.assertEqual([o["email"] for o in r.data["data"]["owners"]], [self.site.owner.email, "sister@shop.test"])
        User.objects.filter(pk=self.site.owner.pk).update(email_verified_at=timezone.now())
        r = self.ask("post", f"platform/shops/{self.shop_id}/owners/", {"email": self.site.owner.email})
        self.assertIn("already an owner", str(r.data))

    def test_what_is_missing_is_said(self):
        for body in ({}, {**NEW, "name": " \n "}, {**NEW, "owner": {}}, {**NEW, "owner": {"email": "nobody"}}):
            self.assertEqual(self.ask("post", "platform/shops/", body).status_code, 400, body)


class VisitTests(Case):
    def visit(self, user=None):
        return self.ask("get", "sales-orders/", user=user, HTTP_X_TENANT_ID=self.shop_id)

    def test_being_in_a_shop_is_written_down_once_per_half_hour(self):
        for _ in range(3):
            self.assertEqual(self.visit().status_code, 200)
        self.assertEqual(self.events(), ["opened"])
        PlatformEvent.objects.update(at=timezone.now() - timedelta(minutes=31))
        self.visit()
        self.assertEqual(self.events(), ["opened", "opened"])
        said = self.ask("get", f"platform/shops/{self.shop_id}/events/").data["results"][0]
        self.assertEqual((said["who"], said["what"]), ("Udaya", "Opened the shop"))

    def test_an_owner_in_their_own_shop_is_not(self):
        self.visit(self.site.owner)
        self.site.tenant.memberships.create(user=self.root)
        self.visit()
        self.assertEqual(self.events(), [])

    def test_looking_at_the_shops_from_outside_is_not_a_visit(self):
        self.ask("get", "platform/shops/")
        self.ask("get", f"platform/shops/{self.shop_id}/")
        self.assertEqual(self.events(), [])


class PauseTests(Case):
    def set(self, status, note="", code=200):
        r = self.ask("post", f"platform/shops/{self.shop_id}/status/", {"status": status, "note": note})
        self.assertEqual(r.status_code, code, r.data)
        return r.data

    def test_a_paused_shop_is_closed_to_its_people_and_its_website(self):
        door = lambda: self.ask("get", "sales-orders/", user=self.site.owner, HTTP_X_TENANT_ID=self.shop_id).status_code  # noqa: E731
        site = lambda: APIClient().get(f"{API}/storefront/world/", **self.site.headers).status_code  # noqa: E731
        self.assertEqual((door(), site()), (200, 200))
        self.set("suspended", code=400)  # say why
        self.assertEqual(self.set("suspended", "No answer since October")["data"]["status"], "suspended")
        self.assertEqual((door(), site()), (403, 401))
        listed = self.ask("get", "tenants/", user=self.site.owner).data["results"][0]
        self.assertEqual(listed["status"], "suspended")  # so the app can say it
        self.set("suspended", "twice")
        self.set("active")
        self.assertEqual((door(), site()), (200, 200))
        self.assertEqual(self.events(), ["paused", "activated"])
        self.set("trial", code=400)

    def test_we_can_still_look_inside(self):
        self.set("suspended", "x")
        self.assertEqual(self.ask("get", "sales-orders/", HTTP_X_TENANT_ID=self.shop_id).status_code, 200)


class CourierTests(Case):
    def test_couriers_are_switched_from_outside_the_shop(self):
        path = f"platform/shops/{self.shop_id}/couriers"
        r = self.ask("patch", f"{path}/ncm/", {"is_active": False})
        self.assertEqual((r.status_code, r.data["data"]["is_active"]), (200, False))
        self.assertEqual(self.ask("patch", f"{path}/pickndrop/", {"pickup_address": "Patan"}).status_code, 200)
        self.assertEqual(self.ask("patch", f"{path}/pickndrop/", {"pickup_address": "Mars"}).status_code, 400)
        self.assertEqual(self.ask("patch", f"{path}/dhl/", {}).status_code, 404)
        self.assertEqual(list(PlatformEvent.objects.order_by("pk").values_list("note", flat=True)), ["Nepal Can Move, off", "Pick & Drop, collects at Patan"])


class LookingTests(Case):
    def order_from(self, site):
        data = PlaceOrderSerializer(data=site.order("x", lines=[{"variant_id": str(site.small.public_id), "quantity": 1}], expected_total="2360.00"))
        data.is_valid(raise_exception=True)
        orders.place_order(Shop(site.store), email="sita@example.com", data=data.validated_data)

    def test_the_list(self):
        quiet, busy = Site("quiet.test"), Site("busy.test")
        self.order_from(busy), self.order_from(busy)
        rows = self.ask("get", "platform/shops/").data["results"]
        self.assertEqual((rows[0]["sites"][0]["domain"], rows[0]["waiting_orders"], rows[0]["online_orders"], rows[0]["sales"]), ("busy.test", 2, 2, "4720.00"))
        self.assertNotIn("sita@example.com", str(rows))
        found = lambda q: [r["id"] for r in self.ask("get", f"platform/shops/?{q}").data["results"]]  # noqa: E731
        self.assertEqual(found("search=QUIET"), [str(quiet.tenant.public_id)])
        self.assertEqual(found(f"search={quiet.owner.email}"), [str(quiet.tenant.public_id)])
        Tenant.objects.filter(pk=quiet.tenant.pk).update(status="suspended")
        self.assertEqual(found("status=suspended"), [str(quiet.tenant.public_id)])
        self.assertEqual(self.ask("get", "platform/shops/?search=%00").status_code, 200)

    def test_a_long_list_costs_no_more_questions(self):
        def cost():
            client = APIClient()
            client.force_authenticate(self.root)
            with self.assertNumQueries(4):  # how many, the shops, their sites, their owners
                client.get(f"{API}/platform/shops/")

        cost()
        Site(), Site()
        cost()

    def test_one_shop(self):
        with override_settings(FONEPAY_ACCOUNTS={self.shop_id: {"merchant_code": "a", "secret": "hush-hush", "username": "b", "password": "c"}}):
            shown = self.ask("get", f"platform/shops/{self.shop_id}/").data["data"]
        self.assertEqual((shown["pays_by_qr"], shown["products"], shown["team"]), (True, 1, 1))
        self.assertNotIn("hush-hush", str(shown))
        self.assertEqual([(c["courier"], c["is_active"]) for c in shown["couriers"]], [("pickndrop", True), ("ncm", True)])
        self.assertEqual(self.ask("get", "platform/shops/00000000-0000-0000-0000-000000000000/").status_code, 404)

    def test_the_overview_says_what_needs_doing(self):
        busy = Site("busy.test")
        self.order_from(busy)
        OnlineOrder.objects.filter(tenant=busy.tenant).update(created_at=timezone.now() - timedelta(hours=5))
        StoreAPICredential.objects.filter(store=self.site.store).update(last_used_at=timezone.now())
        self.add()
        seen = self.ask("get", "platform/overview/").data["data"]
        self.assertEqual(seen["shops"]["trial"] + seen["shops"].get("active", 0), 3)
        todo = seen["todo"]
        self.assertEqual([(s["shop_name"], s["count"]) for s in todo["orders_waiting"]], [(busy.tenant.name, 1)])
        self.assertEqual([s["domain"] for s in todo["quiet_sites"]], ["busy.test"])
        self.assertIn("rita@himal.test", [o["email"] for o in todo["owners_away"]])
        self.assertEqual((seen["sales"]["amount"], seen["sales"]["orders"], len(seen["sales"]["days"])), ("2360.00", 1, 30))
        self.assertEqual(seen["best"][0]["shop_name"], busy.tenant.name)
        self.assertEqual(seen["events"][0]["what"], "Added the shop")
        self.assertNotIn("sita@example.com", str(seen))
        Store.objects.all().delete()
        self.assertEqual(self.ask("get", "platform/overview/").data["data"]["todo"]["quiet_sites"], [])

    def test_an_order_still_to_be_paid_is_not_waiting_for_a_call(self):
        busy = Site("busy.test")
        self.order_from(busy)
        OnlineOrder.objects.filter(tenant=busy.tenant).update(created_at=timezone.now() - timedelta(hours=5), pay_now=100)
        self.assertEqual(self.ask("get", "platform/overview/").data["data"]["todo"]["orders_waiting"], [])
