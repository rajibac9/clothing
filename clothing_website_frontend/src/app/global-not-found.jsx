/**
 * 404 for unknown hosts and unknown paths (src/proxy.js). The root layout lives under the
 * dynamic [site] segment, so there is no single layout to compose a 404 from
 * (Next docs: file-conventions/not-found.md). No world, so neutral system
 * colours; /icon.svg is each shop's own mark, so its logo is here all the same (ADR 0043).
 */

import "@/styles/fonts.css";
import "@/styles/base.css";

export const metadata = { title: "Not found" };

export default function GlobalNotFound() {
  return (
    <html lang="en">
      <body>
        <main id="main" style={{ display: "grid", alignContent: "center", gap: "1.25rem", minHeight: "100dvh", padding: "2rem clamp(1.5rem, 8vw, 8rem)", fontFamily: '"Anek", ui-sans-serif, system-ui, sans-serif', fontSize: "1.125rem" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- no world here: the shop's address draws its own mark, and an unknown one draws nothing */}
          <img src="/icon.svg" alt="" width={72} height={72} />
          <h1 style={{ fontSize: "clamp(2.5rem, 7vw, 5.5rem)", lineHeight: 1, letterSpacing: "-0.04em", textWrap: "balance" }}>We can’t find this page.</h1>
          <p>It may have moved, or the address has a typo.</p>
          <p>
            {/* a full page load on purpose: the home page has its own document and layout */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ display: "inline-flex", alignItems: "center", minHeight: "3rem", paddingInline: "1.5rem", background: "CanvasText", color: "Canvas", fontWeight: 600, textDecoration: "none" }}>
              Go to the home page
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
