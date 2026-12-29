/**
 * Uploaded photos and clips, on the store's own address (ADR 0025).
 *
 * The backend stores public product media under `/media/tenant/<tenant id>/…`
 * with a new random name for every upload, so a file never changes and can be
 * cached for good. This streams them from MEDIA_ORIGIN: the 3D rail can use
 * them as textures (same origin), the resizer can shrink them, there is no
 * mixed content, and the ERP's address stays private.
 */

const TIMEOUT_MS = 8_000;
const SEGMENT = /^[\w-][\w.-]{0,199}$/;
/** No SVG or HTML: nothing that could run as a page on the store's address. */
const TYPES = /^(image\/(?:jpeg|png|webp|gif|avif)|video\/(?:mp4|webm))$/;
const PASS = ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"];

const refuse = (/** @type {number} */ status) =>
  new Response(null, { status, headers: { "Cache-Control": status === 404 ? "public, max-age=60" : "no-store" } });

/**
 * @param {string[]} segments path under /media/
 * @param {string | undefined} tenantId this deployment's tenant
 */
export function mediaAllowed(segments, tenantId) {
  if (segments.length === 0 || segments.length > 8 || !segments.every((s) => SEGMENT.test(s))) return false;
  return segments[0] !== "tenant" || (Boolean(tenantId) && segments[1] === tenantId && segments.length > 2);
}

/**
 * @param {Request} request
 * @param {string[]} segments
 * @param {{ MEDIA_ORIGIN?: string, ERP_TENANT_ID?: string }} env the tenant is the one whose store is asked
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<Response>}
 */
export async function serveMedia(request, segments, env, fetchImpl = fetch) {
  if (!env.MEDIA_ORIGIN || !mediaAllowed(segments, env.ERP_TENANT_ID)) return refuse(404);

  const headers = new Headers({ Accept: "image/*,video/*" });
  for (const name of ["range", "if-none-match", "if-modified-since"]) {
    const v = request.headers.get(name);
    if (v) headers.set(name, v);
  }
  // the time limit is for the first byte; a long clip on a slow phone may take longer
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  const gone = () => ctrl.abort();
  request.signal?.addEventListener("abort", gone, { once: true });

  /** @type {Response} */
  let upstream;
  try {
    upstream = await fetchImpl(new URL(`/media/${segments.join("/")}`, env.MEDIA_ORIGIN), {
      method: request.method === "HEAD" ? "HEAD" : "GET",
      headers,
      redirect: "error",
      cache: "no-store",
      signal: ctrl.signal,
    });
  } catch {
    return refuse(502);
  } finally {
    clearTimeout(timer);
  }

  const ok = [200, 206, 304].includes(upstream.status);
  const type = (upstream.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!ok || (upstream.status !== 304 && !TYPES.test(type))) {
    await upstream.body?.cancel();
    return refuse(ok || upstream.status === 404 ? 404 : 502);
  }

  const out = new Headers({
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  for (const name of PASS) {
    const v = upstream.headers.get(name);
    // fetch has already undone any compression, so its length would be wrong
    if (v && !(name === "content-length" && upstream.headers.get("content-encoding"))) out.set(name, v);
  }
  return new Response(request.method === "HEAD" ? null : upstream.body, { status: upstream.status, headers: out });
}
