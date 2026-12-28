/**
 * POST /api/revalidate: the backend says something changed, so pages are
 * rebuilt on the next visit instead of after the 5-minute window. The old copy
 * is served until the new one is ready ("max"), never thrown away: if the ERP
 * drops at that moment the shop stays open. Signed
 * (src/lib/revalidate.js); 404 until REVALIDATE_SECRET is set.
 */

import { revalidateTag } from "next/cache";
import { refreshDriver } from "@/lib/api-server.js";
import { storeHostOf } from "@/lib/request-host.js";
import { verifyRevalidate } from "@/lib/revalidate.js";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_BODY_BYTES = 16 * 1024;

/** @param {Request} request */
export async function POST(request) {
  const host = storeHostOf(request);
  if (!host) return Response.json({ error: "unknown_store" }, { status: 404, headers: NO_STORE });
  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) return Response.json({ error: "too_large" }, { status: 413, headers: NO_STORE });

  const result = verifyRevalidate({
    secret: process.env.REVALIDATE_SECRET,
    signature: request.headers.get("x-signature"),
    timestamp: request.headers.get("x-timestamp"),
    body,
  });
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status, headers: NO_STORE });

  await refreshDriver();
  for (const tag of result.tags) revalidateTag(`${host}:${tag}`, "max");
  return Response.json({ revalidated: result.tags }, { headers: NO_STORE });
}
