"""
Fonepay on this computer, as three developers describe it (see providers/fonepay.py).
Tests and the site's sandbox use it, so neither ever asks the real one.
"""

import hashlib
import hmac
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ACCOUNT = {"merchant_code": "NBQM", "secret": "a7e3512f5032480a83137793cb2021dc", "username": "shop", "password": "word"}


class FakeFonepay(ThreadingHTTPServer):
    """`paid` holds the numbers somebody paid; `down` makes it stop answering; `everyone_pays` pays each code when it is asked about."""

    daemon_threads = True

    def __init__(self, port=0):
        self.codes, self.paid, self.asked = {}, set(), 0
        self.down = self.everyone_pays = False
        super().__init__(("127.0.0.1", port), Handler)

    def start(self):
        threading.Thread(target=self.serve_forever, daemon=True).start()
        return self

    @property
    def url(self):
        return f"http://127.0.0.1:{self.server_port}/api"

    def reply(self, method, body):
        signed = {
            "thirdPartyDynamicQrDownload": ("amount", "prn", "merchantCode", "remarks1", "remarks2"),
            "thirdPartyDynamicQrGetStatus": ("prn", "merchantCode"),
        }.get(method)
        if signed is None:
            return 404, {"message": "Not found"}
        right = hmac.new(ACCOUNT["secret"].encode(), ",".join(body[k] for k in signed).encode(), hashlib.sha512).hexdigest()
        if body["dataValidation"] != right:
            return 406, {"errorCode": 406, "message": "Data Validation Failed"}
        if (body["username"], body["password"]) != (ACCOUNT["username"], ACCOUNT["password"]):
            return 406, {"errorCode": 406, "message": "Invalid username"}
        prn = body["prn"]
        if method.endswith("Download"):
            if prn in self.codes or len(prn) > 25:
                return 406, {"errorCode": 406, "message": "Invalid PRN"}
            self.codes[prn] = body["amount"]
            return 201, {"message": "successfull", "qrMessage": f"000201010212153137910524005204460000000000{prn}5802NP6304ABCD", "statusCode": 201, "success": True}
        self.asked += 1
        paid = prn in self.codes and (self.everyone_pays or prn in self.paid)
        # really: an unpaid one says "failed"
        return 200, {"prn": prn, "merchantCode": body["merchantCode"], "paymentStatus": "success" if paid else "failed", "fonepayTraceId": 4711 if paid else 0}


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.path == "/set":  # the sandbox's journeys play the shopper's bank: {"down": …, "everyone_pays": …}
            for name in ("down", "everyone_pays"):
                setattr(self.server, name, bool(body.get(name, getattr(self.server, name))))
            return self._send(200, {})
        if self.server.down:
            self.close_connection = True
            return self.connection.close()
        self._send(*self.server.reply(self.path.rsplit("/", 1)[-1], body))

    def _send(self, status, body):
        raw = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, *args):
        pass


if __name__ == "__main__":  # python fake_fonepay.py <port>: the sandbox's Fonepay
    import sys

    FakeFonepay(int(sys.argv[1])).serve_forever()
