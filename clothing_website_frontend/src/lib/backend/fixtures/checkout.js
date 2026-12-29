/**
 * Buying in the demo shops, so ordering can be tried without the backend. It
 * asks and answers what the real one does (apps/storefront), but nothing leaves
 * this process: no email goes out, nobody calls, no stock moves, and orders are
 * forgotten on restart. The code is always DEMO_CODE and the page says so.
 */

import { AVAILABLE_CAP, stockOf } from "../../contracts.js";
import { lineTotal, sum, toPaisa } from "../../money.js";
import { areasOf, deliveryTo, findArea } from "./areas.js";

export const DEMO_CODE = "123456";
const MAX_ORDERS = 200;
const MOBILE = /^(?:00977|\+?977)?(9[678]\d{8})$/;

/** Pages and route handlers may each hold a copy of this module. @type {Map<string, import("../../contracts.js").OrderDTO>} */
const orders = (/** @type {any} */ (globalThis)[Symbol.for("fashion-space.demo-orders")] ??= new Map());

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
    const problem = lines.some((/** @type {any} */ l) => l.problem) ? "check_lines" : zone ? null : "choose_area";
    return {
      currency: "NPR", lines, subtotal, problem, canOrder: problem === null,
      delivery: zone,
      total: zone ? sum([subtotal, zone.fee]) : null,
      vatIncluded: shop.commerce.vat === false ? null : vatInside(subtotal),
      paymentMethods: [
        { code: "cod", available: zone?.cod === true, comingSoon: false },
        { code: "advance", available: zone?.cod === false, comingSoon: false },
        { code: "esewa", available: false, comingSoon: true },
      ],
    };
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
      if (!q.paymentMethods.some((m) => m.code === body.payment_method && m.available)) throw refused(400, "payment_unavailable", "That way to pay isn't available here.");
      if (q.total !== body.expected_total) throw refused(409, "total_changed", `The total is now NPR ${q.total}. Please check it before you order.`);
      /** @type {import("../../contracts.js").OrderDTO} */
      const order = {
        id: crypto.randomUUID(), number: `DEMO-${String(orders.size + 1).padStart(4, "0")}`, stage: "received",
        placedAt: new Date().toISOString(), confirmBy: new Date(Date.now() + 24 * 3600_000).toISOString(), currency: "NPR",
        lines: q.lines.map((l) => ({ name: l.name ?? "", sku: l.sku ?? "", quantity: l.quantity, price: l.price ?? "0.00", total: l.total ?? "0.00" })),
        subtotal: q.subtotal, delivery: { label: q.delivery.label, fee: q.delivery.fee, eta: q.delivery.eta },
        vatIncluded: q.vatIncluded, total: q.total, paymentMethod: body.payment_method, paid: false, tracking: null,
      };
      if (orders.size >= MAX_ORDERS) orders.delete(orders.keys().next().value ?? "");
      orders.set(id, order);
      return order;
    },

    async order(host, id) {
      for (const [key, order] of orders) if (order.id === id && key.startsWith(`${host}:`)) return order;
      return null;
    },
  };
}
