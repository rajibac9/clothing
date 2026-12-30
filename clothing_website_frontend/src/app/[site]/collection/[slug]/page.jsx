/**
 * Gallery / the rail: one piece per screen with its full dock, hard cuts,
 * alternating sides on desktop, then the index. No card grid.
 */

import Link from "next/link";
import { notFound } from "next/navigation";
import StoreNotFound from "../../not-found.jsx";
import { getCollection, getPiece, getWorld, listCollections } from "@/lib/api-server.js";
import { toPaisa } from "@/lib/money.js";
import { formatAmount, formatNPR } from "@/lib/npr.js";
import { collectionMeta } from "@/lib/page-meta.js";
import { collectionLd, crumbsLd } from "@/lib/seo.js";
import { IndexList } from "@/sections/IndexList.jsx";
import { Station } from "@/sections/Station.jsx";
import { JsonLd } from "@/ui/JsonLd.jsx";
import styles from "./page.module.css";

const NONE = "__none__";

/**
 * Every address is its own finished page, built ahead and complete without JavaScript,
 * so a tap waits for the page itself, never for an empty frame (ADR 0031).
 */
export const instant = false;

/**
 * @param {{ params: { site: string } }} props
 * @returns {Promise<{ slug: string }[]>}
 */
export async function generateStaticParams({ params }) {
  const refs = await listCollections(params.site);
  return (refs.length ? refs.map((r) => r.slug) : [NONE]).map((slug) => ({ slug }));
}

/**
 * @param {{ params: Promise<{ site: string, slug: string }> }} props
 * @returns {Promise<import("next").Metadata>}
 */
export async function generateMetadata({ params }) {
  const { site, slug } = await params;
  const [world, col] = await Promise.all([getWorld(site), slug === NONE ? null : getCollection(site, slug)]);
  return world && col ? collectionMeta(world, col) : { robots: { index: false } };
}

/** @param {{ params: Promise<{ site: string, slug: string }> }} props */
export default async function CollectionPage({ params }) {
  const { site, slug } = await params;
  if (slug === NONE) notFound();
  const [world, col] = await Promise.all([getWorld(site), getCollection(site, slug)]);
  if (!world) notFound();
  if (!col) return <StoreNotFound />; // rendered here, so it is there without JavaScript too

  const pieces = (await Promise.all(col.pieces.map((p) => getPiece(site, p.slug)))).filter((p) => p !== null);
  const prices = pieces.map((p) => p.price).sort((a, b) => (toPaisa(a) < toPaisa(b) ? -1 : toPaisa(a) > toPaisa(b) ? 1 : 0));
  const shown = pieces.filter((p) => p.cutout || p.images.length); // a whole screen is for a photo; the list has them all
  const total = String(shown.length).padStart(2, "0");
  const range = prices.length
    ? prices[0] === prices[prices.length - 1]
      ? formatNPR(prices[0])
      : `${formatNPR(prices[0])}–${formatAmount(prices[prices.length - 1])}`
    : null;

  return (
    <main id="main">
      <header className={`frame ${styles.head}`}>
        <h1 className={styles.title}>{col.name}</h1>
        {col.nameNe ? (
          <p lang="ne" className={styles.ne}>
            {col.nameNe}
          </p>
        ) : null}
        {range ? (
          <p className="mono">
            {pieces.length} {pieces.length === 1 ? "piece" : "pieces"} · {range}
          </p>
        ) : null}
        {col.description ? <p className={styles.desc}>{col.description}</p> : null}
      </header>

      {shown.map((piece, i) => (
        <Station
          key={piece.slug}
          piece={piece}
          world={world}
          host={site}
          indexLabel={`${String(i + 1).padStart(2, "0")}/${total}`}
          station={i % 2 === 1 ? "rail-b" : "rail-a"}
          priority={i === 0}
          fullScreen
        />
      ))}

      <section className={`frame ${styles.end}`} aria-labelledby="whole-rail">
        <h2 id="whole-rail" className={styles.endTitle}>
          {pieces.length > 0 ? "Everything in this collection" : "Nothing here yet."}
        </h2>
        {pieces.length > 0 ? <IndexList pieces={pieces} /> : null}
        <p>
          <Link href={world.story === "c-rack" ? "/shop" : "/"} className={styles.back}>
            See everything in the shop
          </Link>
        </p>
      </section>
      <JsonLd data={[collectionLd(col, world), crumbsLd(world, [{ name: col.name, path: `/collection/${slug}` }])]} />
    </main>
  );
}
