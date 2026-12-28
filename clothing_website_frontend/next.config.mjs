import { IMAGE_QUALITY, IMAGE_WIDTHS, SHADOW_WIDTH } from "./src/ui/img.js";

/**
 * Next.js configuration.
 * Cache Components is the recommended caching model in Next 16 (see
 * node_modules/next/dist/docs/app/getting-started/caching.md and ADR 0010).
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  cacheComponents: true,
  // e2e only: a second build with kalo-dhaago pinned to the Shutter lives in
  // .next-shutter (scripts/build-e2e.mjs, ADR 0020). Production uses .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  partialPrefetching: true,
  reactStrictMode: true,
  poweredByHeader: false,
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
  // The page never needs a camera, a frame around it, or to be guessed at.
  // form-action: the no-JS order form opens WhatsApp, which redirects between its own hosts.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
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
