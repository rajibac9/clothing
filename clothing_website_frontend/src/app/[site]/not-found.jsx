/**
 * 404 inside a known store (a missing piece, collection or any unknown
 * path), in the store's own tokens and layout. Unknown hosts use
 * app/global-not-found.jsx.
 */

import Link from "next/link";

export default function StoreNotFound() {
  return (
    <main id="main" className="frame" style={{ paddingBlock: "15vh", rowGap: "1rem" }}>
      <h1>This isn’t on the rail.</h1>
      <p>It may have sold out, or the link has a typo.</p>
      <p>
        <Link href="/">Back to the clothes</Link>
      </p>
    </main>
  );
}
