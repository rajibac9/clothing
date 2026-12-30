/**
 * 404 inside a known store (a missing piece, collection or any unknown
 * path), in the store's own tokens and layout. Unknown hosts use
 * app/global-not-found.jsx.
 */

import Link from "next/link";

export default function StoreNotFound() {
  return (
    <main id="main" className="frame" style={{ paddingBlock: "clamp(4rem, 18vh, 11rem)", rowGap: "1.25rem" }}>
      <h1 style={{ fontSize: "var(--fs-title)", lineHeight: 1.05, letterSpacing: "-0.03em" }}>We can’t find this page.</h1>
      <p>It may have moved, or the address has a typo.</p>
      <p>
        <Link href="/" style={{ display: "inline-flex", alignItems: "center", minHeight: "3rem", paddingInline: "1.5rem", background: "var(--ink)", color: "var(--ground)", fontWeight: 600, textDecoration: "none" }}>
          Go to the shop
        </Link>
      </p>
    </main>
  );
}
