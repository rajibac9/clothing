/** POST /api/checkout/email { email }: emails a six-digit code. The backend limits how many. */

import { checkoutPost, shopperAddress } from "@/lib/checkout-request.js";

/** @param {Request} request */
export const POST = (request) => checkoutPost(request, (checkout, host, body) => checkout.sendCode(host, { email: body?.email }, shopperAddress(request)));
