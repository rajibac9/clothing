/** POST /api/checkout/quote { lines: [{ variant, quantity }], branch } → QuoteDTO: what this bag costs, sent to that branch's area. */

import { checkoutPost, linesOf } from "@/lib/checkout-request.js";

/** @param {Request} request */
export const POST = (request) => checkoutPost(request, (checkout, host, body) => checkout.quote(host, { lines: linesOf(body), branch: body?.branch ?? "" }));
