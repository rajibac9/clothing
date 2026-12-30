import { IMAGE_QUALITY, IMAGE_WIDTHS, SHADOW_WIDTH } from "./src/ui/img.js";

/**
 * Next.js configuration.
 * Cache Components is the recommended caching model in Next 16 (see
 * node_modules/next/dist/docs/app/getting-started/caching.md and ADR 0010).
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  cacheComponents: true,
  // e2e only: a second build with closet-nepal pinned to the Shutter lives in
  // .next-shutter (scripts/build-e2e.mjs, ADR 0020). Production uses .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  partialPrefetching: true,
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false, // the page while we work on it is the page a shopper sees
  // uploaded photos are resized on the way out (src/ui/img.js); only our own /media/ files
  images: {
    localPatterns: [{ pathname: "/media/**", search: "" }],
    remotePatterns: [],
    deviceSizes: IMAGE_WIDTHS.slice(1),
    imageSizes: [SHADOW_WIDTH, IMAGE_WIDTHS[0]],
    qualities: [IMAGE_QUALITY],
    formats: ["image/webp"],
    minimumCacheTTL: 2_678_400, // 31 days; an upload never changes under its name
  },
  // The checkout may ask where the shopper is, to pin the door (ADR 0036). The page never needs a camera, a frame around it, or to be guessed at.
  // form-action: the no-JS order form opens WhatsApp, which redirects between its own hosts.
  headers: async () => [
    // a returning visitor has the photos already; a photo replaced under its own name shows within a day (ADR 0032)
    { source: "/assets/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=2592000" }] },
    { source: "/assets/fonts/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=()" },
      ],
    },
    {
      source: "/((?!media/).*)",
      headers: [
        {
          key: "Content-Security-Policy",
          value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self' https://wa.me https://*.whatsapp.com",
        },
      ],
    },
  ],
  experimental: {
    // Root layout is under the dynamic [site] segment (ADR 0010).
    globalNotFound: true,
    // Turbopack's default CSS chunking merged the /gallery demo's CSS (and with
    // it its font) into a chunk every store page loads. "graph" groups CSS
    // per route (research/fonts/newsreader.md, "Measured"). Home now serves
    // both stories, so its CSS carries both; the font is self-hosted and
    // preloaded only where the Gallery renders (ADR 0020).
    cssChunking: "graph",
  },
};

export default nextConfig;
