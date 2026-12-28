"use client";

/**
 * A page that could not be made (the shop's system is down and there is no
 * earlier copy). The store's bar and footer stay, so the shop can still be
 * called or visited; the button asks again without a full reload.
 */

import Link from "next/link";

/** @param {{ error: Error, retry: () => void }} props */
export default function StoreError({ retry }) {
  return (
    <main id="main" className="frame" style={{ paddingBlock: "15vh", rowGap: "1rem" }}>
      <h1>This shelf didn’t load.</h1>
      <p>The shop’s system took too long to answer. It is usually back in a moment.</p>
      <p>
        <button type="button" onClick={() => retry()} style={{ minHeight: "var(--tap)", paddingInline: "1.25rem", font: "inherit", fontWeight: 600 }}>
          Try again
        </button>
      </p>
      <p>
        <Link href="/visit">Call or visit the shop</Link>
      </p>
    </main>
  );
}
