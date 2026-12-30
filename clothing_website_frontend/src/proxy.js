/**
 * Host → route segment (ADR 0010).
 * `brand.com.np/piece/x` is rewritten to `/brand.com.np/piece/x`, so the root
 * layout at src/app/[site]/ knows the store from its params and every cached
 * render is keyed by host.
 *
 * Every path is rewritten except Next internals, `/api/*` (handlers resolve
 * the host themselves via lib/host.js), `/assets/*` (public static files) and
 * `/media/*` (this deployment's uploaded photos, src/app/media).
 * Rewriting *every* other path matters: `/<other-store-host>` must never
 * reach the [site] route directly, or one store could render under another's
 * domain.
 */

import { NextResponse } from "next/server";
import { hostOptions, resolveHost } from "./lib/host.js";
import { knownHosts } from "./lib/sites.js";

/** First path segments that exist under src/app/[site]. */
export const ROOMS = new Set([
  "", "atelier", "bag", "checkout", "collection", "credits", "delivery", "gallery", "icon.svg", "order", "piece", "rack", "robots.txt", "shop", "sitemap.xml", "studio", "visit",
]);

/**
 * @param {import("next/server").NextRequest} request
 * @returns {NextResponse}
 */
export function proxy(request) {
  const result = resolveHost(request.headers.get("host"), process.env.DEV_HOST_OVERRIDE, hostOptions(process.env));

  if (result.kind === "invalid") {
    return new NextResponse("Unknown host", { status: 400 });
  }
  if (result.kind === "redirect") {
    const url = request.nextUrl.clone();
    url.host = result.host;
    url.port = "";
    return NextResponse.redirect(url, 308);
  }

  const url = request.nextUrl.clone();
  // Unknown store, or a path no store has: "/" matches no route, so global-not-found
  // renders a real, server-rendered 404 (a notFound() under the dynamic root layout
  // is blank without JS, and a cached page can't carry a status set here).
  if (url.pathname === "/favicon.ico") url.pathname = "/icon.svg"; // what a browser asks for unprompted
  const known = knownHosts(process.env).has(result.host) && ROOMS.has(url.pathname.split("/")[1]);
  url.pathname = known ? `/${result.host}${url.pathname}` : "/";
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ["/((?!api/|_next/|assets/|media/).*)"],
};
