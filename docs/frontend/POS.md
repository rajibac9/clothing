# POS (Phase 26)

`src/features/pos/` — one of this phase's full-depth modules.

## Flow

```text
POSPage
  ↓ GET /pos/sessions/?status=open, filtered client-side to this cashier's email
  ├─ no open session → OpenRegisterPanel
  │     GET /pos/registers/?is_active=true → pick one → POST /pos/sessions/open/
  └─ open session found → POSTerminal
        search/scan → POST /pos/carts/ (once) → POST /pos/carts/{id}/items/
        qty +/- → PATCH/DELETE .../items/{id}/ → re-GET cart for fresh totals
        Pay → how they paid, and the change to give back → POST /pos/carts/{id}/checkout/
        → "Sale finished": the change in large figures, print the receipt or the bill
```

The pieces shown (`CounterPieces`) and their stock are those of the
register's own warehouse; without it every piece would read "Out".

A cart is created lazily on the first item added, not up front — an
empty cart with no session activity yet is never persisted for no
reason.

## Why every item mutation re-fetches the cart

`POST/PATCH/DELETE .../items/...` each return only the ONE item they
acted on (`apps.pos.views.cart.POSCartViewSet.items`/`item_detail`),
never the whole cart — confirmed by reading the view, not assumed. The
terminal calls `GET /pos/carts/{id}/` after every change specifically to
get the authoritative totals; it never recomputes a subtotal/total in
the browser (spec section 72 — money math stays server-side).

## Speed (spec sections 23-24)

- Autofocus on the search box; `Enter` adds the top search result
  (barcode-scanner-friendly — a scanner types the code then sends
  Enter).
- `Escape` closes the payment modal (native `<Modal>` behavior, not a
  POS-specific binding).
- No additional shortcuts were invented beyond these two — spec section
  24's own "don't make unnecessary shortcuts hard to discover" argues
  against adding bindings with no visible affordance.

## What this phase did NOT build

- Hold/resume sale (`POST /pos/carts/{id}/hold|resume/` exists on the
  backend; not wired into the terminal UI yet).
- Cash-in/cash-out and session-close/reconciliation screens (the
  backend's own `POSSessionViewSet.close`/`cash_in`/`cash_out` actions
  exist; only `open` is used here).
- Customer selection on a cart, and price-override handling.
- Offline support — see "Offline preparation" below.

These are honestly scoped out (spec's own "what NOT to build" pattern,
carried over from the backend phases) rather than half-built.

## Offline preparation (spec section 70)

Nothing here claims offline capability. The terminal's own state (the
active cart) lives in a single component's React state and is fetched
fresh from the backend on every meaningful action — there is no local
queue of unsynced actions today. If offline support is added later, the
natural seam is `api/services/pos.ts`: swapping its functions for
queue-aware versions wouldn't require restructuring `POSTerminal`'s own
UI logic, since it already treats the cart as "whatever the last
successful server response said," never a locally-authoritative value.
