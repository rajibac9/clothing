/**
 * The bag. Lines and totals come from the server (/api/bag/summary);
 * the whole bag goes to the shop as one WhatsApp message. On-site checkout
 * arrives only with the storefront driver (BACKEND_UPGRADE.md P1).
 */

import { getWorld } from "@/lib/api-server.js";
import { BagView } from "@/features/bag/BagView.jsx";
import { rackDepartments } from "@/lib/rack-data.js";
import { KindsRail } from "@/sections/rack/KindsRail.jsx";
import styles from "./page.module.css";

export const metadata = { title: "Bag", robots: { index: false }, alternates: { canonical: "/bag" } };

/** @param {{ params: Promise<{ site: string }> }} props */
export default async function BagPage({ params }) {
  const { site } = await params;
  const world = await getWorld(site);
  if (!world) return null;
  const kinds = world.story === "c-rack" ? await rackDepartments(site) : [];

  return (
    <main id="main" className={`frame ${styles.bag}`}>
      <h1 className={styles.title}>Your bag</h1>
      <BagView
        brand={world.brand.name}
        whatsapp={world.contact.whatsapp}
        viber={world.contact.orderChannel === "viber" ? world.contact.viber : null}
        vat={world.commerce.vat}
        open={world.commerce.enabled}
        zones={world.delivery?.zones}
        empty={kinds.length ? <KindsRail kinds={kinds} /> : null}
      />
    </main>
  );
}
