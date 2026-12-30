/** /shop/jackets: every piece of one kind (ADR 0043). */

import Link from "next/link";
import { getWorld } from "@/lib/api-server.js";
import { toPaisa } from "@/lib/money.js";
import { formatAmount, formatNPR } from "@/lib/npr.js";
import { kindMeta, photoOf } from "@/lib/page-meta.js";
import { shopKinds } from "@/lib/rack-data.js";
import { crumbsLd, kindLd } from "@/lib/seo.js";
import { kindHref, kindPath } from "@/sections/rack/departments.js";
import { Hung } from "@/sections/rack/Hung.jsx";
import { ShopTabs } from "@/sections/rack/ShopTabs.jsx";
import { JsonLd } from "@/ui/JsonLd.jsx";
import StoreNotFound from "../../not-found.jsx";
import styles from "../shop.module.css";

const NONE = "__none__";

/** Built ahead and complete without JavaScript (ADR 0031). */
export const instant = false;

/** @param {{ params: { site: string } }} props @returns {Promise<{ kind: string }[]>} */
export async function generateStaticParams({ params }) {
  const kinds = await shopKinds(params.site);
  return (kinds.length ? kinds.map(kindPath) : [NONE]).map((kind) => ({ kind }));
}

/** @param {{ params: Promise<{ site: string, kind: string }> }} props */
async function read({ params }) {
  const { site, kind } = await params;
  const [world, kinds] = await Promise.all([getWorld(site), shopKinds(site)]);
  return { world, kinds, here: kinds.find((k) => kindPath(k) === kind) ?? null };
}

/** @param {{ params: Promise<{ site: string, kind: string }> }} props @returns {Promise<import("next").Metadata>} */
export async function generateMetadata(props) {
  const { world, here } = await read(props);
  return world && here ? kindMeta(world, here, photoOf(here.pieces[0])) : { title: "Not found", robots: { index: false } };
}

/** @param {{ params: Promise<{ site: string, kind: string }> }} props */
export default async function KindPage(props) {
  const { world, kinds, here } = await read(props);
  if (!world || !here) return <StoreNotFound />;
  const prices = here.pieces.map((p) => p.price).sort((a, b) => (toPaisa(a) < toPaisa(b) ? -1 : 1));
  const [low, high] = [prices[0], prices[prices.length - 1]];

  return (
    <main id="main" className={styles.shop}>
      <header className={styles.head}>
        <nav className={styles.crumbs} aria-label="You are here">
          <Link href="/shop" prefetch={false}>
            Shop
          </Link>
        </nav>
        <h1 className={styles.title}>{here.name}</h1>
        <p className={styles.sum}>
          {here.pieces.length} {here.pieces.length === 1 ? "piece" : "pieces"} · {low === high ? formatNPR(low) : `${formatNPR(low)}–${formatAmount(high)}`}
        </p>
      </header>
      <ShopTabs kinds={kinds} now={here.id} />
      <div className={styles.rows}>
        <Hung pieces={here.pieces} stands={here.stands} low={here.wheel} eager vat={world.commerce.vat} />
      </div>
      <JsonLd data={[kindLd(here, kindHref(here), world), crumbsLd(world, [{ name: "Shop", path: "/shop" }, { name: here.name, path: kindHref(here) }])]} />
    </main>
  );
}
