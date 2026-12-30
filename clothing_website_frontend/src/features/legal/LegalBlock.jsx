/**
 * Seller identity and consumer terms, shown on every page (master prompt §12):
 * legal name, PAN/VAT, e-invoice notice, return window, complaints contact.
 */

import { telHref } from "@/ui/hrefs.js";
import styles from "./LegalBlock.module.css";

/**
 * @param {{ world: import("@/worlds/schema.js").World, returns?: boolean }} props
 *   returns = say the return window here; a footer that links to /delivery, where it is, needn't (ADR 0044)
 */
export function LegalBlock({ world, returns = true }) {
  const legalName = world.legal?.name ?? world.brand.name;
  const complaints = world.policy.complaintsPhone ?? world.contact.whatsapp;
  const tel = telHref(complaints);
  return (
    <section className={styles.legal} aria-labelledby="legal-title">
      <h2 id="legal-title">Sold by {legalName}</h2>
      {world.legal?.pan ? <p>PAN {world.legal.pan}</p> : null}
      <p>An electronic invoice is issued for every order.</p>
      <p>
        {returns ? `Returns within ${world.policy.returnDays} days of delivery. ` : null}Complaints:{" "}
        {tel ? <a href={tel}>{complaints}</a> : complaints}.
      </p>
      {world.legal?.docscpNo ? <p>E-commerce registration {world.legal.docscpNo}</p> : null}
    </section>
  );
}
