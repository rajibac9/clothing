import hashlib
import hmac
import json
import threading
from datetime import timedelta
from http.server import BaseHTTPRequestHandler, HTTPServer
from io import StringIO

from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from apps.products.services import ProductService
from apps.settings.services import update_store, update_tax_settings
from apps.storefront.models import SiteRefresh
from apps.storefront.services.refresh import MAX_ATTEMPTS, deliver, enqueue

from .factories import Site, make_category

SECRET = "a-secret-of-enough-length"


class FakeSite(HTTPServer):
    """Stands in for the website and checks the signature the way it does."""

    def __init__(self, status=200):
        self.status, self.calls = status, []
        super().__init__(("127.0.0.1", 0), self.Handler)
        threading.Thread(target=self.serve_forever, daemon=True).start()

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            body = self.rfile.read(int(self.headers["Content-Length"]))
            stamp = self.headers["X-Timestamp"]
            good = "sha256=" + hmac.new(SECRET.encode(), f"{stamp}.{body.decode()}".encode(), hashlib.sha256).hexdigest()
            self.server.calls.append((self.path, self.headers["X-Signature"] == good, json.loads(body)["tags"]))
            self.send_response(self.server.status)
            self.send_header("Location", "/elsewhere")
            self.end_headers()

        def log_message(self, *args):
            pass


@override_settings(STOREFRONT_REVALIDATE_SECRET=SECRET)
class RefreshTests(APITestCase):
    def setUp(self):
        self.site = Site()
        SiteRefresh.objects.all().delete()

    def queued(self):
        tags = {t for row in SiteRefresh.objects.all() for t in row.tags}
        SiteRefresh.objects.all().delete()
        return tags

    def web(self, status=200):
        web = FakeSite(status)
        self.addCleanup(web.server_close)
        self.addCleanup(web.shutdown)
        override = override_settings(STOREFRONT_REVALIDATE_URL=f"http://127.0.0.1:{web.server_port}/{{domain}}")
        override.enable()
        self.addCleanup(override.disable)
        return web

    def test_what_changes_names_the_pages_it_shows_on(self):
        parent = make_category(self.site.tenant, name="Tops")
        child = make_category(self.site.tenant, name="Tees", parent=parent)
        SiteRefresh.objects.all().delete()
        product = ProductService.update_product(product=self.site.product, category=child)
        piece = {"piece:boxy-tee", "collections", "collection:tees", "collection:tops"}
        self.assertEqual(self.queued(), piece)
        image = ProductService.add_image(product=product, image_url="https://x.test/a.webp")
        self.assertEqual(self.queued(), piece)
        ProductService.remove_image(product=product, image=image)
        self.assertEqual(self.queued(), piece)
        self.site.tenant.save()
        self.assertEqual(self.queued(), {"world"})
        update_tax_settings(tenant=self.site.tenant, business=self.site.business, actor=self.site.owner, fields={"tax_enabled": False})
        self.assertEqual(self.queued(), {"all"})

    def test_many_edits_make_one_signed_call(self):
        web = self.web()
        for _ in range(3):
            self.site.product.save()
        self.site.tenant.save()
        self.assertEqual(deliver(), 1)
        self.assertEqual(web.calls, [(f"/{self.site.domain}", True, ["collections", "piece:boxy-tee", "world"])])
        self.assertEqual((SiteRefresh.objects.count(), deliver()), (0, 0))

    def test_more_than_the_site_accepts_becomes_all(self):
        web = self.web()
        enqueue(tenant_id=self.site.tenant.pk, tags=[f"piece:p{i}" for i in range(101)])
        deliver()
        self.assertEqual(web.calls[0][2], ["all"])

    def test_a_failure_waits_longer_each_time_then_gives_up(self):
        web = self.web(status=302)  # a redirect is a failure too: it is never followed
        self.site.tenant.save()
        now = timezone.now() + timedelta(seconds=1)
        self.assertEqual((deliver(now), len(web.calls)), (0, 1))
        self.assertEqual((deliver(now), len(web.calls)), (0, 1))
        for _ in range(MAX_ATTEMPTS):
            now += timedelta(hours=1)
            deliver(now)
        self.assertEqual((len(web.calls), SiteRefresh.objects.count()), (MAX_ATTEMPTS, 0))

    def test_an_inside_address_is_never_called(self):
        web = self.web()
        for domain in ("localhost", "127.0.0.1", "169.254.169.254", "127.0.0.1:8000/x", "a b.test"):
            update_store(store=self.site.store, fields={"domain": domain})
            self.site.tenant.save()
            deliver()
        self.assertEqual(web.calls, [])

    def test_deleting_a_product_queues_one_message_not_one_per_size(self):
        product = self.site.add_product("Never stocked")
        self.site.add_variant(product, "S")
        SiteRefresh.objects.all().delete()
        product.delete()
        self.assertEqual([row.tags for row in SiteRefresh.objects.all()], [["collections", "piece:never-stocked"]])

    @override_settings(STOREFRONT_REVALIDATE_SECRET="")
    def test_without_a_connected_site_nothing_is_queued(self):
        self.site.product.save()
        self.assertEqual(SiteRefresh.objects.count(), 0)

    def test_the_worker_does_a_round(self):
        web, out = self.web(), StringIO()
        self.site.tenant.save()
        call_command("storefront_worker", "--once", stdout=out)
        self.assertIn("sites refreshed: 1", out.getvalue())
        self.assertEqual(len(web.calls), 1)
