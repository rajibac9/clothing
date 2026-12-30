/**
 * Root layout, one per store host (ADR 0010). The proxy rewrites each request
 * to /<host>/..., so `params.site` is the store. Tokens and the pre-paint
 * clock script are inlined in <head>, so the first paint is already in the
 * store's colours with the true open/closed state: no flash.
 */

import "@/styles/fonts.css";
import "@/styles/tokens.css";
import "@/styles/base.css";
import "@/styles/grid.css";
import "@/styles/print.css";

import { notFound } from "next/navigation";
import { Suspense } from "react";
import { preload } from "react-dom";
import { getWorld, getWorldIssue, listCollections, listSites } from "@/lib/api-server.js";
import { rackDepartments } from "@/lib/rack-data.js";
import { ClosedShop } from "@/sections/ClosedShop.jsx";
import { RackBar } from "@/sections/rack/RackBar.jsx";
import { RackFooter } from "@/sections/rack/RackFooter.jsx";
import { SiteBar } from "@/sections/SiteBar.jsx";
import { SiteFooter } from "@/sections/SiteFooter.jsx";
import { clockScript } from "@/lib/clock-script.js";
import { devCleanScript } from "@/lib/dev-clean.js";
import { sellsOnSite } from "@/lib/delivery.js";
import { CleanLinks } from "@/ui/CleanLinks.jsx";
import { TOKEN_KEYS } from "@/worlds/schema.js";

/** @returns {Promise<{ site: string }[]>} */
export async function generateStaticParams() {
  return (await listSites()).map((site) => ({ site }));
}

/**
 * @param {{ params: Promise<{ site: string }> }} props
 * @returns {Promise<import("next").Metadata>}
 */
export async function generateMetadata({ params }) {
  const site = (await params).site;
  const world = await getWorld(site);
  if (!world) {
    const issue = await getWorldIssue(site);
    if (issue.state === "unknown") return {};
    return { title: issue.name ? `${issue.name} · back soon` : "Back soon", robots: { index: false } };
  }
  const line = world.coverLine ?? `Clothes from ${world.brand.name}, ${world.locations[0].city}. ${sellsOnSite(world) ? "Order online" : "Order on WhatsApp"}.`;
  return {
    metadataBase: new URL(`https://${world.host}`),
    title: { default: world.brand.name, template: `%s · ${world.brand.name}` },
    description: line,
    icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }] },
    openGraph: { type: "website", siteName: world.brand.name, title: world.brand.name, description: line, locale: "en_NP" },
    // a demo store's sample photos don't belong in search results (ADR 0018)
    ...(world.demo ? { robots: { index: false } } : {}),
    formatDetection: { telephone: false },
  };
}

/** @type {import("next").Viewport} */
export const viewport = {
  width: "device-width",
  initialScale: 1,
};

/**
 * @param {{ children: React.ReactNode, params: Promise<{ site: string }> }} props
 */
export default async function SiteLayout({ children, params }) {
  const { site } = await params;
  const world = await getWorld(site);
  if (!world) {
    const issue = await getWorldIssue(site);
    if (issue.state === "unknown") notFound();
    return <ClosedShop name={issue.state === "invalid" ? issue.name : null} />;
  }
  const rail = (await listCollections(site))[0] ?? null;
  const clean = devCleanScript();

  // Values are validated #rrggbb, so this string cannot carry anything else.
  const tokens = `:root{${TOKEN_KEYS.map((k) => `--${k}:${world.tokens[k]}`).join(";")}}`;
  const primary = world.locations[0];
  const onRack = world.story === "c-rack";
  const departments = onRack ? await rackDepartments(site) : null;
  if (onRack) for (const cut of ["400", "600-wide"]) preload(`/assets/fonts/anek-latin-${cut}.woff2`, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });

  return (
    <html
      lang="en"
      data-world={world.host}
      data-story={world.story}
      data-dressing={world.scene?.dressing}
      suppressHydrationWarning
    >
      <head>
        {clean ? <script dangerouslySetInnerHTML={{ __html: clean }} /> : null}
        <style dangerouslySetInnerHTML={{ __html: tokens }} />
        <script dangerouslySetInnerHTML={{ __html: clockScript(world.hours[primary.code], (world.closures?.[primary.code] ?? []).map((c) => c.date)) }} />
      </head>
      {/* extensions mark <body> before React starts; ours has no attributes to get wrong (ADR 0032) */}
      <body suppressHydrationWarning>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <Suspense fallback={null}>
          <CleanLinks />
        </Suspense>
        {departments ? <RackBar world={world} departments={departments} /> : <SiteBar world={world} rail={rail} />}
        {children}
        {departments ? <RackFooter world={world} departments={departments} /> : <SiteFooter world={world} rail={rail} />}
      </body>
    </html>
  );
}
