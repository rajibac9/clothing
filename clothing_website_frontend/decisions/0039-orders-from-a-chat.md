# 0039: Orders from a chat are typed into one screen, and every order says where it came from

- Status: Accepted. Builds on [0036](0036-the-couriers-areas-and-a-pin.md).
- Date: 2026-12-29
- Deciders: founder ("a fast New order screen for WhatsApp, Instagram and phone orders, with a source field"; "website and chat orders shown separately in reports"), engineering

## Context
Many orders are still made in a message or a call. The normal sales order form asks for things a chat does not have and not for what a courier needs, and
nothing said which orders the website brought.

## Decision
- **Sales → Chat Order** is one screen: where they ordered, the phone number, the area, the pieces, the money. It makes a confirmed order with its pieces
  reserved, and the rider can be booked from the same screen.
- **The phone number fills in the rest:** the name and last address, how many orders came back or were cancelled, and a warning if they already ordered this week.
- **The area decides the branch and the fee,** as at checkout. Staff may type another fee, a discount, and a price if their role allows it.
- **Pressed twice is one order,** also after a lost answer: the form sends the same key.
- **Every order has a source.** The website and the till set their own, and staff can't choose those. Old website and till orders were marked by a migration; other old
  orders say "not said".
- **The channel report** shows website, chat and phone, till and other, then each source by itself. Sales are what customers were charged, delivery included.

## Consequences
- Counts of returned parcels are this shop's own. What a shopper did at another shop is not shown: that needs a lawyer's answer first.
- Messages are not read automatically: staff type the order.

## Evidence
Backend: `apps/storefront/tests/test_chat_orders.py`, `apps/reports/tests/test_sales_reports.py`. Admin app: `ChatOrderPage.test.tsx`. In a browser: `scripts/sandbox/money.mjs`.
