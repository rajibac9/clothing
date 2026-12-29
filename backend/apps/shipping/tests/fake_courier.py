"""
A courier on this computer, answering the way the real ones do. Tests and the
site's sandbox use it, so that neither ever sends a real rider.
"""

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

KEYS = ("token key:secret", "Token ncm-token")
PND_BRANCHES = [
    {"name": "BALUWATAR", "branch_name": "Baluwatar", "district": "Kathmandu", "municipality": "Kathmandu Metropolitan City", "area": ["BALUWATAR", "MAHARAJGUNJ"], "status": "Active"},  # noqa: E501
    {"name": "KIRTIPUR", "branch_name": "Kirtipur", "district": "Kathmandu", "municipality": "Kirtipur Municipality", "area": ["KIRTIPUR"], "status": "Active"},
    {"name": "BHARATPUR", "branch_name": "Chitwan", "district": "Chitwan", "municipality": "Bharatpur Metropolitan City", "area": [], "status": "Active"},
    {"name": "PATAN", "branch_name": "Imadol", "district": "Lalitpur", "municipality": "Lalitpur Metropolitan City", "area": ["PATAN DHOKA"], "status": "Active"},  # noqa: E501
    {"name": "KALUWAPUR", "branch_name": "Kaluwapur", "district": "Kanchanpur", "municipality": "", "area": [], "status": "Inactive"},
    {"name": "INDIA", "branch_name": "India", "district": "", "municipality": "", "area": [], "status": "Active"},
]
PND_ADDRESSES = ["Jhamsikhel", "Kalo Dhaago, Jhamsikhel Road", "Patan", "Patan"]  # theirs repeats some too
NCM_BRANCHES = [
    {"pk": 1, "name": "TINKUNE", "district_name": "Kathmandu", "areas_covered": "Baluwatar, Baneshwor"},
    {"pk": 2, "name": "POKHARA", "district_name": "Kaski", "areas_covered": "Lakeside"},
]


class FakeCourier(ThreadingHTTPServer):
    """`answer` replaces the next answers: a (status, body) pair, "silence", or "lost": done, but the answer never arrives."""

    daemon_threads = True

    def __init__(self, port=0, first=1):
        self.first = first
        self.calls, self.orders, self.references, self.answer = [], {}, {}, None
        super().__init__(("127.0.0.1", port), Handler)

    def start(self):
        threading.Thread(target=self.serve_forever, daemon=True).start()
        return self

    @property
    def url(self):
        return f"http://127.0.0.1:{self.server_port}"

    def booked(self):
        return [body for path, body in self.calls if path.endswith(("create_order", "order/create"))]

    def reply(self, path, query, body):
        if path.endswith("get_branches"):
            return 200, {"message": {"status": "success", "data": {"branches": PND_BRANCHES}}}
        if path.endswith("create_order"):
            order_id = f"PND-{len(self.orders) + self.first}"
            self.orders[order_id] = "Open"
            self.references[body["vendorTrackingNumber"]] = order_id
            link = f"https://pickndropnepal.com/track/{order_id}"
            return 200, {"data": {"status": "success", "data": {"orderID": order_id, "tracking_url": link, "delivery_charge": 100, "status": "Open"}}}
        if path.endswith("get_order_details"):
            order_id = self.references.get(query["order_id"][0], query["order_id"][0])
            if order_id not in self.orders:
                return 200, {"message": {"status": "error", "message": "No order details found for the given vendor."}}
            reference = next((r for r, i in self.references.items() if i == order_id), "")
            row = {"order_name": order_id, "reference_id": reference, "status": self.orders[order_id], "delivery_amount": "100"}
            return 200, {"message": {"status": "success", "data": [row]}}
        if path.endswith("cancel_order"):
            if self.orders.get(body["orderID"]) != "Open":
                return 200, {"message": {"status": "error", "message": "Only open orders can be canceled."}}
            self.orders[body["orderID"]] = "Cancelled"
            return 200, {"message": {"status": "success", "message": "Order canceled successfully.", "data": body["orderID"]}}
        if path.endswith("business_address"):
            return 200, {"message": {"status": "success", "data": {"vendor_name": "Platform", "addresses": PND_ADDRESSES}}}
        if path.endswith("pickup_notification"):
            return 200, {"data": {"status": "success", "message": "Notified"}}
        if path.endswith("/v2/branches"):
            return 200, NCM_BRANCHES
        if path.endswith("/order/create"):
            order_id = 6999 + len(self.orders) + self.first
            self.orders[str(order_id)] = "Pickup Order Created"
            return 200, {"Message": "Order Successfully Created", "orderid": order_id, "delivery_charge": "150"}
        if path.endswith("/orders/statuses"):
            known = {str(i): self.orders[str(i)] for i in body["orders"] if str(i) in self.orders}
            return 200, {"result": known, "errors": []}
        if path.endswith("/ticket/create/new"):
            return 200, {"message": "Ticket created"}
        return 404, {"detail": "Not found."}


class Handler(BaseHTTPRequestHandler):
    def _handle(self):
        parts = urlsplit(self.path)
        length = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(length)) if length else None
        if self.headers["Authorization"] not in KEYS:
            return self._send(401, {"exc_type": "AuthenticationError"})
        if parts.path == "/set":  # the sandbox's journeys play the courier: {"orders": {id: status}, "answer": …}
            self.server.orders.update(body.get("orders", {}))
            self.server.answer = body.get("answer")
            return self._send(200, {})
        self.server.calls.append((parts.path, body))
        if self.server.answer == "lost":
            self.server.reply(parts.path, parse_qs(parts.query), body)
        if self.server.answer in ("silence", "lost"):
            self.close_connection = True
            return self.connection.close()
        self._send(*(self.server.answer or self.server.reply(parts.path, parse_qs(parts.query), body)))

    do_GET = do_POST = do_PUT = _handle

    def _send(self, status, body):
        raw = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, *args):
        pass


if __name__ == "__main__":  # python fake_courier.py <port>: the sandbox's courier
    import sys
    import time
    from pathlib import Path

    # shoppers there choose from the real areas, beside the few the tests know
    listed = json.loads((Path(__file__).parent.parent / "data" / "pickndrop_areas.json").read_text(encoding="utf8"))["branches"]
    ours = {b["name"] for b in PND_BRANCHES}
    PND_BRANCHES += [
        {"name": b["name"], "district": b["district"], "municipality": b["municipality"], "area": [a[0] for a in b["areas"]], "status": "Active"}
        for b in listed
        if b["name"] not in ours
    ]

    FakeCourier(int(sys.argv[1]), first=int(time.time())).serve_forever()  # a number is never used twice, even after a restart
