/**
 * The quiet page a known store shows when its own data fails validation
 * (CHARTER §9: never a broken or empty shop). No tokens (they may be the
 * broken part), no prices, no stock: just the name and "back soon".
 * The fix is on the owner's side; the console names the failing fields.
 * Title and noindex come from the layout's generateMetadata.
 */

import "@/styles/base.css";

/** @param {{ name: string | null }} props */
export function ClosedShop({ name }) {
  return (
    <html lang="en">
      <body>
        <main id="main" style={{ padding: "15vh 1.5rem", maxWidth: "36rem" }}>
          <h1>{name ?? "This shop"} is tidying the shelves.</h1>
          <p style={{ marginTop: "1rem" }}>The website is back in a moment. Please try again shortly.</p>
        </main>
      </body>
    </html>
  );
}
