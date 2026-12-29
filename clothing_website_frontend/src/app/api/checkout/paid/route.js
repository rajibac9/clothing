/** POST /api/checkout/paid { order } → { stage }: has the payment arrived? The backend asks Fonepay; nothing the browser says counts. */

import { checkoutPost } from "@/lib/checkout-request.js";

/** @param {Request} request */
export const POST = (request) =>
  checkoutPost(request, async (checkout, host, body) => {
    const order = await checkout.payCheck(host, String(body?.order));
    return order && { stage: order.stage };
  });
