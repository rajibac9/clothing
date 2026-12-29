/**
 * Buying in the demo shops, so ordering can be tried without the backend. It
 * asks and answers what the real one does (apps/storefront), but nothing leaves
 * this process: no email goes out, nobody calls, no stock moves, and orders are
 * forgotten on restart. The code is always DEMO_CODE and the page says so. In a
 * shop whose world says `commerce.payFirst`, payment is by QR as with Fonepay
 * (ADR 0038): the code only says "nothing to pay", and pays itself.
 */

import { AVAILABLE_CAP, stockOf } from "../../contracts.js";
import { lineTotal, sum, toPaisa } from "../../money.js";
import { areasOf, deliveryTo, findArea } from "./areas.js";

export const DEMO_CODE = "123456";
/** Reads "DEMO SHOP: NOTHING TO PAY". */
const DEMO_QR = { size: 33, path: "M4 4h7v1h-7zM13 4h2v1h-2zM16 4h1v1h-1zM18 4h1v1h-1zM22 4h7v1h-7zM4 5h1v1h-1zM10 5h1v1h-1zM14 5h1v1h-1zM16 5h1v1h-1zM19 5h2v1h-2zM22 5h1v1h-1zM28 5h1v1h-1zM4 6h1v1h-1zM6 6h3v1h-3zM10 6h1v1h-1zM14 6h3v1h-3zM22 6h1v1h-1zM24 6h3v1h-3zM28 6h1v1h-1zM4 7h1v1h-1zM6 7h3v1h-3zM10 7h1v1h-1zM13 7h1v1h-1zM15 7h1v1h-1zM17 7h1v1h-1zM20 7h1v1h-1zM22 7h1v1h-1zM24 7h3v1h-3zM28 7h1v1h-1zM4 8h1v1h-1zM6 8h3v1h-3zM10 8h1v1h-1zM15 8h2v1h-2zM18 8h3v1h-3zM22 8h1v1h-1zM24 8h3v1h-3zM28 8h1v1h-1zM4 9h1v1h-1zM10 9h1v1h-1zM12 9h1v1h-1zM14 9h1v1h-1zM16 9h1v1h-1zM19 9h2v1h-2zM22 9h1v1h-1zM28 9h1v1h-1zM4 10h7v1h-7zM12 10h1v1h-1zM14 10h1v1h-1zM16 10h1v1h-1zM18 10h1v1h-1zM20 10h1v1h-1zM22 10h7v1h-7zM13 11h2v1h-2zM17 11h1v1h-1zM20 11h1v1h-1zM4 12h1v1h-1zM7 12h1v1h-1zM9 12h2v1h-2zM12 12h1v1h-1zM15 12h1v1h-1zM18 12h1v1h-1zM20 12h2v1h-2zM23 12h1v1h-1zM4 13h2v1h-2zM13 13h5v1h-5zM26 13h3v1h-3zM5 14h1v1h-1zM10 14h3v1h-3zM16 14h3v1h-3zM20 14h3v1h-3zM24 14h2v1h-2zM27 14h1v1h-1zM4 15h2v1h-2zM7 15h1v1h-1zM9 15h1v1h-1zM13 15h2v1h-2zM16 15h2v1h-2zM20 15h2v1h-2zM23 15h6v1h-6zM6 16h1v1h-1zM10 16h5v1h-5zM18 16h1v1h-1zM23 16h1v1h-1zM25 16h4v1h-4zM8 17h1v1h-1zM11 17h1v1h-1zM13 17h1v1h-1zM15 17h1v1h-1zM17 17h5v1h-5zM23 17h1v1h-1zM28 17h1v1h-1zM4 18h1v1h-1zM10 18h4v1h-4zM15 18h1v1h-1zM17 18h2v1h-2zM22 18h2v1h-2zM26 18h1v1h-1zM28 18h1v1h-1zM5 19h1v1h-1zM8 19h1v1h-1zM11 19h1v1h-1zM13 19h1v1h-1zM15 19h1v1h-1zM22 19h1v1h-1zM24 19h2v1h-2zM4 20h7v1h-7zM14 20h1v1h-1zM16 20h2v1h-2zM20 20h6v1h-6zM27 20h2v1h-2zM12 21h2v1h-2zM16 21h5v1h-5zM24 21h3v1h-3zM28 21h1v1h-1zM4 22h7v1h-7zM13 22h1v1h-1zM15 22h2v1h-2zM18 22h3v1h-3zM22 22h1v1h-1zM24 22h1v1h-1zM26 22h1v1h-1zM4 23h1v1h-1zM10 23h1v1h-1zM12 23h3v1h-3zM16 23h1v1h-1zM18 23h1v1h-1zM20 23h1v1h-1zM24 23h2v1h-2zM27 23h1v1h-1zM4 24h1v1h-1zM6 24h3v1h-3zM10 24h1v1h-1zM14 24h1v1h-1zM19 24h6v1h-6zM4 25h1v1h-1zM6 25h3v1h-3zM10 25h1v1h-1zM12 25h2v1h-2zM15 25h1v1h-1zM18 25h2v1h-2zM22 25h2v1h-2zM26 25h2v1h-2zM4 26h1v1h-1zM6 26h3v1h-3zM10 26h1v1h-1zM13 26h2v1h-2zM19 26h2v1h-2zM22 26h1v1h-1zM28 26h1v1h-1zM4 27h1v1h-1zM10 27h1v1h-1zM18 27h1v1h-1zM20 27h1v1h-1zM24 27h3v1h-3zM28 27h1v1h-1zM4 28h7v1h-7zM12 28h1v1h-1zM16 28h1v1h-1zM21 28h2v1h-2zM24 28h3v1h-3zM28 28h1v1h-1z" };
const DEMO_PAYS_AFTER_MS = 6_000;
const CODE_LASTS_MS = 5 * 60_000;
const MAX_ORDERS = 200;
const MOBILE = /^(?:00977|\+?977)?(9[678]\d{8})$/;

/** Pages and route handlers may each hold a copy of this module. @type {Map<string, import("../../contracts.js").OrderDTO>} */
const orders = (/** @type {any} */ (globalThis)[Symbol.for("fashion-space.demo-orders")] ??= new Map());

/** When each unpaid order first showed its code. @type {Map<string, number>} */
const shown = (/** @type {any} */ (globalThis)[Symbol.for("fashion-space.demo-codes")] ??= new Map());

/** @param {number} status @param {string | null} code @param {string} message @param {Record<string, string[]>} [errors] */
const refused = (status, code, message, errors) => Object.assign(new Error(message), { status, code, errors });

/** 13% is already inside every price. @param {string} amount */
const vatInside = (amount) => (Math.round((Number(toPaisa(amount)) * 13) / 113) / 100).toFixed(2);

/**
 * @param {(host: string) => import("./index.js").Catalogue | null} catalogue
 * @param {(host: string) => import("../../../worlds/schema.js").World | null} world
 * @returns {import("../../contracts.js").Checkout}
 */
export function createDemoCheckout(catalogue, world) {
  /** @param {string} host @param {any} body @returns {import("../../contracts.js").QuoteDTO | null} */
  function quote(host, body) {
    const cat = catalogue(host);
    const shop = world(host);
    if (!cat || !shop) return null;
    const lines = body.lines.map((/** @type {{ variant_id: string, quantity: number }} */ { variant_id: id, quantity }) => {
      const piece = cat.pieces.find((p) => p.variants.some((v) => v.id === id));
      const v = piece?.variants.find((x) => x.id === id);
      const left = stockOf(cat.stock[id] ?? 0).available;
      return {
        variantId: id, slug: piece?.slug ?? null, name: piece?.name ?? null, sku: v?.sku ?? null,
        size: piece?.sizes.find((s) => s.code === v?.size)?.label ?? v?.size ?? null,
        colour: piece?.colours.find((c) => c.code === v?.colour)?.name ?? null,
        quantity, price: v?.price ?? null, total: v ? lineTotal(v.price, quantity) : null, available: Math.min(left, AVAILABLE_CAP),
        problem: !v ? "unavailable" : piece?.preorder ? null : left === 0 ? "out_of_stock" : left < quantity ? "not_enough" : null,
      };
    });
    const zone = deliveryTo(shop, body.branch);
    const subtotal = sum(lines.flatMap((/** @type {any} */ l) => l.total ?? []));
    const byQr = shop.commerce.payFirst === "delivery";
    const total = zone ? sum([subtotal, zone.fee]) : null;
    const none = { comingSoon: false, payNow: "0.00", payLater: "0.00" };
    const problem = lines.some((/** @type {any} */ l) => l.problem) ? "check_lines" : zone ? null : "choose_area";
    return {
      currency: "NPR", lines, subtotal, problem, canOrder: problem === null,
      delivery: zone,
      total,
      vatIncluded: shop.commerce.vat === false ? null : vatInside(subtotal),
      paymentMethods: [
        { ...none, code: "cod", available: zone?.cod === true, payNow: byQr && zone ? zone.fee : "0.00", payLater: (byQr ? subtotal : total) ?? "0.00" },
        ...(byQr ? [/** @type {const} */ ({ ...none, code: "fonepay", available: zone !== null, payNow: total ?? "0.00" })] : []),
        { ...none, code: "advance", available: zone?.cod === false && !byQr, payLater: total ?? "0.00" },
        { ...none, code: "esewa", available: false, comingSoon: true },
      ],
    };
  }

  /** @param {string} host @param {string} id */
  function find(host, id) {
    for (const [key, order] of orders) if (order.id === id && key.startsWith(`${host}:`)) return order;
    return null;
  }

  return {
    async areas(host) {
      const shop = world(host);
      return shop && areasOf(shop);
    },

    async quote(host, body) {
      return quote(host, body);
    },

    async sendCode(_host, { email }) {
      if (!/^\S+@\S+\.\S+$/.test(email ?? "")) throw refused(400, null, "email", { email: ["Enter a valid email address."] });
      return { expiresIn: 600, resendIn: 60, demoCode: DEMO_CODE };
    },

    async verifyCode(_host, { email, code }) {
      if (String(code).trim() !== DEMO_CODE) throw refused(400, "bad_code", "That code is wrong or has expired.");
      return { emailProof: `demo:${email}`, expiresIn: 600 };
    },

    async place(host, data) {
      const body = /** @type {any} */ (data);
      const id = `${host}:${body.idempotency_key}`;
      const before = orders.get(id);
      if (before) return before;
      if (!String(body.email_proof).startsWith("demo:")) throw refused(403, "email_not_verified", "Please confirm your email again.");
      /** @type {Record<string, string[]>} */
      const errors = {};
      if (!MOBILE.test(String(body.phone).replace(/[\s()-]/g, ""))) errors.phone = ["Enter a Nepali mobile number, like 9812345678."];
      if (!body.name) errors.name = ["This field may not be blank."];
      for (const f of ["municipality", "tole", "landmark"]) if (!body.address?.[f]) errors[f] = ["This field may not be blank."];
      if (!findArea(body.address?.branch, body.address?.area)) errors.area = ["Choose your area from the list."];
      if (Object.keys(errors).length) throw refused(400, null, "form", errors);
      const q = quote(host, { lines: body.lines, branch: body.address.branch });
      if (!q) return null;
      if (!q.canOrder || !q.delivery || !q.total) throw refused(409, q.problem, "Something in your bag changed. Please look at it again.");
      const way = q.paymentMethods.find((m) => m.code === body.payment_method && m.available);
      if (!way) throw refused(400, "payment_unavailable", "That way to pay isn't available here.");
      if (way.payNow !== (body.expected_pay_now ?? "0.00")) throw refused(409, "pay_now_changed", "How this shop is paid just changed. Please look at it again.");
      if (q.total !== body.expected_total) throw refused(409, "total_changed", `The total is now NPR ${q.total}. Please check it before you order.`);
      const first = way.payNow !== "0.00";
      const day = new Date(Date.now() + 24 * 3600_000).toISOString();
      /** @type {import("../../contracts.js").OrderDTO} */
      const order = {
        id: crypto.randomUUID(), number: `DEMO-${String(orders.size + 1).padStart(4, "0")}`, stage: first ? "unpaid" : "received",
        placedAt: new Date().toISOString(), confirmBy: first ? null : day, holdUntil: first ? new Date(Date.now() + 15 * 60_000).toISOString() : null, currency: "NPR",
        lines: q.lines.map((l) => ({ name: l.name ?? "", sku: l.sku ?? "", quantity: l.quantity, price: l.price ?? "0.00", total: l.total ?? "0.00" })),
        subtotal: q.subtotal, delivery: { label: q.delivery.label, fee: q.delivery.fee, eta: q.delivery.eta },
        vatIncluded: q.vatIncluded, total: q.total, paymentMethod: body.payment_method, paid: false, payNow: first ? way.payNow : null, paidSoFar: "0.00",
        leftToPay: q.total, tracking: null,
      };
      if (orders.size >= MAX_ORDERS) orders.delete(orders.keys().next().value ?? "");
      orders.set(id, order);
      return order;
    },

    async order(host, id) {
      return find(host, id);
    },

    async payCode(host, id) {
      const order = find(host, id);
      if (!order) return null;
      if (order.stage !== "unpaid" || !order.payNow) throw refused(409, "not_waiting", "This order is no longer waiting for a payment.");
      const at = shown.get(id) ?? Date.now();
      shown.set(id, at);
      return { amount: order.payNow, expiresAt: new Date(at + CODE_LASTS_MS).toISOString(), ...DEMO_QR };
    },

    async payCheck(host, id) {
      const order = find(host, id);
      if (order?.stage === "unpaid" && order.payNow && Date.now() - (shown.get(id) ?? Infinity) > DEMO_PAYS_AFTER_MS) {
        const all = order.payNow === order.total;
        const paid = order.payNow;
        Object.assign(order, { stage: "received", holdUntil: null, payNow: null, paid: all, paidSoFar: paid, leftToPay: all ? "0.00" : order.subtotal });
      }
      return order;
    },
  };
}
