"use client";

/**
 * When even the store's layout could not be made. No store data here (that is
 * what failed), so neutral system colours, like global-not-found.jsx.
 */

import "@/styles/base.css";

/** @param {{ error: Error, retry: () => void }} props */
export default function GlobalError({ retry }) {
  return (
    <html lang="en">
      <body>
        <main id="main" style={{ padding: "15vh 1.5rem", maxWidth: "36rem" }}>
          <title>Back in a moment</title>
          <h1>The shop is catching its breath.</h1>
          <p style={{ marginBlock: "1rem" }}>The website couldn’t reach the shop’s system. Please try again shortly.</p>
          <button type="button" onClick={() => retry()} style={{ minHeight: 44, paddingInline: "1.25rem", font: "inherit" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
