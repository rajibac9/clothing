# 0038: Paying by Fonepay QR, all of it or only the delivery fee

- Status: Accepted. Amends [0033](0033-orders-on-the-site-and-one-backend.md) and [0035](0035-buy-on-the-site-first.md): Fonepay comes before eSewa.
- Date: 2026-12-29
- Deciders: founder ("Fonepay QR before eSewa, because one QR works with nearly every bank app"; "paying the delivery fee in advance on cash orders"), engineering

## Context
Cash on delivery costs the shop a delivery each time a parcel is refused. A shopper who has paid the delivery fee has covered that. Areas without cash on
delivery had no way to pay on the site at all: the shop explained it on the phone.

## Decision
- **One QR code, with the amount in it,** on the order's own page. Each shop has its own Fonepay merchant account, so the money goes straight to its bank
  and never through the platform. Its keys live only in the backend's `.env`.
- **The owner has two switches** (Website → Payment by QR): shoppers can pay by QR; and cash orders pay the delivery fee by QR first.
- **An order that waits for a payment is `unpaid`.** Its pieces are held for 15 minutes, up to 45 while codes are being shown. Staff are not asked to call,
  and no email goes out, until the money is there. If it never comes the order goes away by itself.
- **Only Fonepay's answer to our own server counts.** It sends no signal, so the server asks: when the page asks every few seconds, and from the worker for
  shoppers who closed the page. A code works for 5 minutes; a payment made with an older one still counts.
- **An order with money in it is never cancelled by the clock.** Money that arrives too late, or twice, is recorded, the shop is emailed, and the order stands
  under "Money to send back".
- **The shopper agrees to an amount:** the order says what the page showed for now and for later, and is refused if the owner changed the switches meanwhile.
- **"Save the code as a picture"**, because most shoppers hold the only phone they have. The code is always dark on light, whatever the shop's colours.
- The code is drawn by the backend with `reportlab`, which was already installed. No new package on either side.

## Consequences
- Refunds are made by hand in the bank, then recorded. The interface described to us has none.
- The demo shop Tana Bana plays all of this with a code that says "nothing to pay" and pays itself.
- eSewa stays "coming soon".

## To be verified
**The real Fonepay has never been asked.** It has no public document. The client (`apps/payments/providers/fonepay.py`) follows three developers who describe the same
interface: [DexA1948](https://github.com/DexA1948/fonepay-dynamic-qr-demo/blob/master/API_Details.md),
[Kushal Baral](https://blog.baralkushal.com.np/blog/integrate-fonepay/) and [Raj Poudel](https://poudelraj.com.np/blog/fonepay-dynamic-qr-integration-nodejs).
Before a shop switches it on: check it against the document that comes with a merchant account, then pay and refund a small amount for real.

## Evidence
Backend: `apps/storefront/tests/test_online_pay.py`. Site: `tests/unit/demo-checkout.test.js`, `tests/e2e/buy.spec.js`. In a browser on the real backend, with a
Fonepay of this computer's own: `scripts/sandbox/money.mjs`. The code on a screenshot of the page was read back with a separate QR reader (OpenCV).
