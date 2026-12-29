/**
 * POST /api/checkout/pay { order } → PayCode & { seconds }: a QR code for an
 * order that waits for a payment. `seconds` is how long it still works, because
 * a phone's own clock can be minutes out.
 */

import { checkoutPost } from "@/lib/checkout-request.js";

/** @param {Request} request */
export const POST = (request) =>
  checkoutPost(request, async (checkout, host, body) => {
    const code = await checkout.payCode(host, String(body?.order));
    return code && { ...code, seconds: Math.max(0, Math.round((Date.parse(code.expiresAt) - Date.now()) / 1000)) };
  });
