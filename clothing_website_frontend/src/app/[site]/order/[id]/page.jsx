/**
 * One order, on an address only the shopper has (it is in their email). Always
 * asked live, never cached or indexed, and it never shows a phone or an address.
 */

import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getOrder, getWorld } from "@/lib/api-server.js";
import { formatNPR } from "@/lib/npr.js";
import { waLink } from "@/lib/whatsapp.js";
import bag from "../../bag/page.module.css";
import styles from "./page.module.css";

export const metadata = { title: "Your order", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** @typedef {import("@/lib/contracts.js").OrderDTO} OrderDTO */

/** Still to be paid before it is sent. @param {OrderDTO} o */
const owes = (o) => o.paymentMethod === "advance" && !o.paid;

/** @type {Record<OrderDTO["stage"], { title: string, says: (o: OrderDTO) => string }>} */
const STAGES = {
  received: {
    title: "We have your order",
    says: (o) => `The shop will call you to confirm it${owes(o) ? " and tell you how to pay" : ""}${o.confirmBy ? `, by ${when(o.confirmBy)}` : ""}. Your pieces are kept for you until then.`,
  },
  accepted: { title: "Your order is confirmed", says: (o) => `${owes(o) ? "It is sent when your payment has arrived. Delivery then takes" : "The shop is getting it ready. Delivery takes"} ${o.delivery.eta || "a few days"}.` },
  sent: { title: "Your order is on its way", says: (o) => (o.paymentMethod === "cod" ? `Please keep ${formatNPR(o.total)} ready for the rider.` : "It is already paid.") },
  cancelled: { title: "This order was cancelled", says: (o) => `${o.paymentMethod === "advance" ? "If you had already paid, the shop returns it." : "Nothing was charged."} You are welcome to order again.` },
  expired: { title: "This order was not confirmed in time", says: () => "So it was cancelled, and nothing was charged. You are welcome to order again." },
};
/** Once a courier has it, the parcel knows more than the order. @type {Record<string, (typeof STAGES)["sent"]>} */
const PARCEL = {
  delivered: { title: "Your order was delivered", says: () => "We hope it fits. Something wrong? Tell the shop." },
  returned: { title: "Your parcel went back to the shop", says: () => "The courier could not hand it over. Ask the shop to send it again." },
};
const STEPS = /** @type {const} */ ([["received", "Ordered"], ["accepted", "Confirmed"], ["sent", "On its way"]]);

/** @param {OrderDTO} o */
function totalLabel(o) {
  if (o.stage === "cancelled" || o.stage === "expired" || o.tracking?.state === "delivered") return "Total";
  if (o.paymentMethod === "cod" && !o.paid) return "Cash to pay on delivery";
  return owes(o) ? "To pay before it is sent" : "Total, paid";
}

/** @param {string} iso */
const when = (iso) => new Intl.DateTimeFormat("en-GB", { weekday: "long", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kathmandu" }).format(new Date(iso));

/** @param {{ params: Promise<{ site: string, id: string }> }} props */
export default function OrderPage({ params }) {
  return (
    <main id="main" className={`frame ${bag.bag}`}>
      <Suspense fallback={<p>Opening your order…</p>}>
        <Order params={params} />
      </Suspense>
    </main>
  );
}

/** @param {{ params: Promise<{ site: string, id: string }> }} props */
async function Order({ params }) {
  await connection();
  const { site, id } = await params;
  const world = await getWorld(site);
  /** @type {OrderDTO | null} */
  let order;
  try {
    order = await getOrder(site, id);
  } catch (error) {
    console.error(`[order] ${site}:`, error instanceof Error ? error.message : error);
    return (
      <>
        <h1 className={bag.title}>We can’t open it just now</h1>
        <p>Your order is safe. Please load this page again in a minute.</p>
      </>
    );
  }
  if (!order || !world) {
    return (
      <>
        <h1 className={bag.title}>We can’t find that order</h1>
        <p>
          Check the link in your email. <Link href="/">Back to the clothes →</Link>
        </p>
      </>
    );
  }

  const parcel = order.stage === "sent" ? order.tracking : null;
  const stage = (parcel && PARCEL[parcel.state]) || STAGES[order.stage];
  // only a courier ever tells us it arrived
  const steps = parcel ? [...STEPS, /** @type {const} */ (["delivered", "Delivered"])] : STEPS;
  const at = parcel?.state === "delivered" ? 3 : parcel?.state === "returned" ? -1 : STEPS.findIndex(([code]) => code === order.stage);
  const ask = waLink(world.contact.whatsapp, `Namaste ${world.brand.name}, about my order ${order.number}:`);
  return (
    <>
      <p className="mono">{order.number}</p>
      <h1 className={bag.title}>{stage.title}</h1>
      <p className={styles.lede}>{stage.says(order)}</p>
      {world.demo ? <p>This is a demo shop: nothing was really ordered, and nobody will call.</p> : null}
      {at >= 0 ? (
        <ol className={styles.steps} aria-label="Where it is">
          {steps.map(([code, label], i) => (
            <li key={code} data-done={i <= at ? "" : undefined} aria-current={i === at ? "step" : undefined}>
              {label}
            </li>
          ))}
        </ol>
      ) : null}
      {parcel?.url?.startsWith("https://") ? (
        <p>
          <a href={parcel.url} rel="noopener noreferrer">
            Follow it with {parcel.courier} →
          </a>
        </p>
      ) : null}
      <ul className={styles.lines}>
        {order.lines.map((l) => (
          <li key={l.sku}>
            <span>
              {l.quantity} × {l.name} <span className="mono">{l.sku}</span>
            </span>
            <span>{formatNPR(l.total)}</span>
          </li>
        ))}
        <li>
          <span>Delivery, {order.delivery.label}</span>
          <span>{formatNPR(order.delivery.fee)}</span>
        </li>
        <li className={styles.total}>
          <span>{totalLabel(order)}</span>
          <span>{formatNPR(order.total)}</span>
        </li>
      </ul>
      {ask ? (
        <p>
          Something to change? <a href={ask} rel="noopener">Ask the shop on WhatsApp</a>
        </p>
      ) : null}
    </>
  );
}
