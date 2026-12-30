/** /delivery: what it costs, how long it takes, how to pay, and sending it back (ADR 0043). All of it the shop's own data. */

import { getWorld } from "@/lib/api-server.js";
import { sellsOnSite } from "@/lib/delivery.js";
import { deliveryMeta } from "@/lib/page-meta.js";
import { waLink } from "@/lib/whatsapp.js";
import { DeliveryTable } from "@/sections/DeliveryTable.jsx";
import { telHref } from "@/ui/hrefs.js";
import styles from "./page.module.css";

/** @param {{ params: Promise<{ site: string }> }} props @returns {Promise<import("next").Metadata>} */
export async function generateMetadata({ params }) {
  const world = await getWorld((await params).site);
  return world ? deliveryMeta(world) : {};
}

/** @param {{ params: Promise<{ site: string }> }} props */
export default async function DeliveryPage({ params }) {
  const world = await getWorld((await params).site);
  if (!world) return null;
  const zones = world.delivery?.zones ?? [];
  const cash = zones.filter((z) => z.cod);
  const first = zones.filter((z) => !z.cod);
  const wa = waLink(world.contact.whatsapp, `Namaste ${world.brand.name}, a question about delivery:`);
  const complaints = world.policy.complaintsPhone ?? world.contact.whatsapp;
  const tel = telHref(complaints);

  return (
    <main id="main" className={`frame ${styles.page}`}>
      <h1 className={styles.title}>Delivery and returns</h1>
      <div className={styles.parts}>
        {zones.length ? (
          <section aria-labelledby="fees">
            <h2 id="fees">Delivery</h2>
            <div>
              <DeliveryTable zones={zones} payFirst={world.commerce.payFirst} />
              {sellsOnSite(world) && zones.some((z) => z.byArea) ? <p>Choose your area at checkout to see its exact fee before you order.</p> : null}
            </div>
          </section>
        ) : null}
        {zones.length ? (
          <section aria-labelledby="paying">
            <h2 id="paying">Paying</h2>
            <div>
              {cash.length ? (
                <p>
                  Cash on delivery: {cash.map((z) => z.label).join(", ")}.{world.commerce.payFirst ? " The delivery fee is paid when you order." : ""}
                </p>
              ) : null}
              {first.length ? <p>Paid before it leaves the shop: {first.map((z) => z.label).join(", ")}.</p> : null}
              {world.commerce.vat === false ? null : <p>Every price already includes VAT.</p>}
            </div>
          </section>
        ) : null}
        <section aria-labelledby="returns">
          <h2 id="returns">Returns</h2>
          <div>
            <p>
              Returns within {world.policy.returnDays} days of delivery. Call or write to us first, at {tel ? <a href={tel}>{complaints}</a> : complaints}.
            </p>
          </div>
        </section>
        <section aria-labelledby="help">
          <h2 id="help">Questions</h2>
          <div>
            <p className={styles.ways}>
              {wa ? (
                <a href={wa} rel="noopener">
                  Ask on WhatsApp
                </a>
              ) : null}
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
