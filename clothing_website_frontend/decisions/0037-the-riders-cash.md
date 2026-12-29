# 0037: The riders' cash is matched to orders by the courier's statement

- Status: Accepted. Builds on [0034](0034-parcels-by-courier.md).
- Date: 2026-12-29
- Deciders: founder ("matching the courier's cash to delivered orders"), engineering

## Context
Most orders are cash on delivery. The courier keeps that cash for days, takes its fee out, and pays one sum for many parcels. Nothing said which orders
that sum was for, so an order stayed unpaid and missing cash was not noticed. The courier account is the platform's, so one sum can hold parcels of many shops.

## Decision
- **A platform admin enters the courier's statement** (E-commerce → Courier Cash): paste its rows and the parcels named in them are ticked, with the cash
  and the fee we expect. Only what differs is typed.
- **Recording it pays the orders.** The cash becomes a payment on each order, the fee a paid expense of that shop. All of a statement is recorded, or none.
- **Missing cash must be explained:** they still owe it (it stays on the list), they lost it (the shop's loss), or the shopper paid the shop directly.
- **The platform then pays each shop** its cash less the fees, and writes the transfer down. The server refuses an amount that is no longer what is due.
- **A shop sees only its own:** on the way, with the courier, to be paid to it, and paid.
- In the books this cash stands in its own account, "Cash With the Courier" (mapping `COURIER_CASH`), until the shop is paid. Without that mapping it counts as bank.

## Consequences
- A statement can't be undone. The screen says so before it is recorded. A mistake is corrected with a refund or an adjustment by hand.
- Pasting matches parcel numbers only. Amounts in the pasted text are not read, because no real statement of theirs has been seen yet.
- **A fault was found and fixed on the way:** the accounting entry of a sale left out the delivery fee and the order's discount, so every order with a
  delivery fee left the customer's account wrong by that fee. New sales are right; entries made before are not rewritten.

## To be verified
The layout of a real Pick & Drop statement, and whether their fee for a returned parcel is on it.

## Evidence
Backend: `apps/shipping/tests/test_cash.py`. Admin app: `statement.test.ts`, `StatementForm.test.tsx`. In a browser: `scripts/sandbox/money.mjs`.
