/**
 * 404 for unknown hosts and unknown paths (src/proxy.js). The root layout lives under the
 * dynamic [site] segment, so there is no single layout to compose a 404 from
 * (Next docs: file-conventions/not-found.md). No world, so neutral system
 * colours; it must still be calm and useful.
 */

import "@/styles/base.css";

export const metadata = { title: "Not found" };

export default function GlobalNotFound() {
  return (
    <html lang="en">
      <body>
        <main id="main" style={{ padding: "15vh 1.5rem", maxWidth: "36rem" }}>
          <h1>This page isn’t here.</h1>
          <p style={{ marginBlock: "1rem" }}>Check the address, or start again from the front.</p>
          <p>
            {/* a full page load on purpose: the home page has its own document and layout */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/">Go to the home page</a>
          </p>
        </main>
      </body>
    </html>
  );
}
