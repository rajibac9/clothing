/** POST /api/checkout/verify { email, code } → { emailProof }: good for this one checkout. */

import { checkoutPost } from "@/lib/checkout-request.js";

/** @param {Request} request */
export const POST = (request) => checkoutPost(request, (checkout, host, body) => checkout.verifyCode(host, { email: body?.email, code: body?.code }));
