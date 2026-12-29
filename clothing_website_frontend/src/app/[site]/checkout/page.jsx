/**
 * Ordering on the site (ADR 0033): only where the backend can take an order
 * and the shop says where it delivers. Elsewhere the bag still goes to the shop
 * on WhatsApp.
 */

import Link from "next/link";
import { getWorld } from "@/lib/api-server.js";
import { sellsOnSite } from "@/lib/delivery.js";
import { CheckoutView } from "@/features/checkout/CheckoutView.jsx";
import styles from "../bag/page.module.css";

/**
 * The map's pictures. OpenStreetMap's own server is free and asks to be named,
 * but may turn away a busy shop: MAP_TILES_URL and MAP_CREDIT name another then (ADR 0036).
 */
const MAP = {
  tiles: process.env.MAP_TILES_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  credit: { text: process.env.MAP_CREDIT || "© OpenStreetMap contributors", href: "https://www.openstreetmap.org/copyright" },
};

export const metadata = { title: "Checkout", robots: { index: false }, alternates: { canonical: "/checkout" } };

/** @param {{ params: Promise<{ site: string }> }} props */
export default async function CheckoutPage({ params }) {
  const world = await getWorld((await params).site);
  if (!world) return null;

  return (
    <main id="main" className={`frame ${styles.bag}`}>
      <h1 className={styles.title}>Checkout</h1>
      {sellsOnSite(world) ? (
        <CheckoutView brand={world.brand.name} whatsapp={world.contact.whatsapp} vat={world.commerce.vat !== false} map={MAP} />
      ) : (
        <p>
          This shop takes its orders by message. <Link href="/bag">Open the bag</Link> and send it from there.
        </p>
      )}
    </main>
  );
}
