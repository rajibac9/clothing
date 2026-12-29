/**
 * POST /api/checkout/place → OrderDTO. The same `key` sent twice is one order,
 * so a double tap or a retry after a lost answer is safe. `total` is what the
 * shopper saw, and `payNow` what they pay by QR first: if either has changed,
 * nothing is ordered.
 */

import { checkoutPost, linesOf } from "@/lib/checkout-request.js";

/** @param {Request} request */
export const POST = (request) =>
  checkoutPost(request, (checkout, host, body) => {
    const { branch, area, municipality, ward, tole, landmark, pin } = body?.address ?? {};
    return checkout.place(host, {
      idempotency_key: body?.key,
      email_proof: body?.emailProof,
      name: body?.name,
      phone: body?.phone,
      address: { branch, area, municipality, ward: ward || null, tole, landmark, latitude: pin?.[0] ?? null, longitude: pin?.[1] ?? null },
      lines: linesOf(body),
      payment_method: body?.payment,
      expected_total: body?.total,
      expected_pay_now: body?.payNow ?? "0.00",
      note: body?.note ?? "",
    });
  });
