/**
 * Credits for a demo store's sample photos (ADR 0018): every piece shown with
 * a licensed stock photo, its author and its source page. Only demo stores
 * have this room; a real shop gets the store's 404.
 */

import Link from "next/link";
import { notFound } from "next/navigation";
import { getCollection, getWorld, listCollections } from "@/lib/api-server.js";
import { getSampleCredits } from "@/lib/sample-credits.js";
import styles from "./page.module.css";

export const metadata = { title: "Photo credits" };

/** @param {{ params: Promise<{ site: string }> }} props */
export default async function CreditsPage({ params }) {
  const { site } = await params;
  const world = await getWorld(site);
  if (!world) return null; // the layout already 404s
  if (!world.demo) notFound();

  const credits = await getSampleCredits();
  /** @type {{ piece: string, slug: string, credit: import("@/lib/sample-credits.js").SampleCredit }[]} */
  const rows = [];
  for (const ref of await listCollections(site)) {
    const col = await getCollection(site, ref.slug);
    for (const p of col?.pieces ?? []) {
      const credit = p.image ? credits[p.image.url] : undefined;
      if (credit) rows.push({ piece: p.name, slug: p.slug, credit });
    }
  }

  return (
    <main id="main" className={`frame ${styles.credits}`}>
      <h1 className={styles.title}>Photo credits</h1>
      <p>
        This is a demo store. Its clothes are shown with sample photos and short films of real clothes from{" "}
        <a href="https://unsplash.com/">Unsplash</a> and <a href="https://pixabay.com/">Pixabay</a>, used under the{" "}
        <a href="https://unsplash.com/license">Unsplash License</a> and the{" "}
        <a href="https://pixabay.com/service/license-summary/">Pixabay Content License</a>. Photos marked CC BY-SA are from{" "}
        <a href="https://commons.wikimedia.org/">Wikimedia Commons</a>; our cut-outs of them carry the same licence. Backgrounds were removed and
        brand labels blurred. The people in them are not
        connected with this shop and do not endorse it.
      </p>
      <ul className={styles.list}>
        {rows.map((r) => (
          <li key={r.slug}>
            <Link href={`/piece/${r.slug}`}>{r.piece}</Link>
            <span className="mono">
              {r.credit.category} · {r.credit.clip ? "film" : r.credit.back ? "photos" : "photo"} by{" "}
              <a href={r.credit.authorUrl}>{r.credit.author}</a> · <a href={r.credit.page}>source</a>
              {r.credit.backPage ? (
                <>
                  {" "}
                  · <a href={r.credit.backPage}>source of the back</a>
                </>
              ) : null}
              {r.credit.licence.startsWith("CC ") ? (
                <>
                  {" "}
                  · <a href={r.credit.licenceUrl}>{r.credit.licence}</a>, cut out and labels blurred
                </>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}
