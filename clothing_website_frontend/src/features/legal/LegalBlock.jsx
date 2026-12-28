/**
 * Seller identity and consumer terms, shown on every page (master prompt §12):
 * legal name, PAN/VAT, e-invoice notice, return window, complaints contact.
 */

import { telHref } from "@/ui/hrefs.js";
import styles from "./LegalBlock.module.css";

/** @param {{ world: import("@/worlds/schema.js").World }} props */
export function LegalBlock({ world }) {
  const legalName = world.legal?.name ?? world.brand.name;
  const complaints = world.policy.complaintsPhone ?? world.contact.whatsapp;
  const tel = telHref(complaints);
  return (
    <section className={styles.legal} aria-labelledby="legal-title">
      <h2 id="legal-title" className="mono">
        Sold by {legalName}
        {world.legal?.pan ? ` · PAN ${world.legal.pan}` : ""}
      </h2>
      <p>An electronic invoice is issued for every order.</p>
      <p>
        Returns within {world.policy.returnDays} days of delivery. Complaints:{" "}
        {tel ? <a href={tel}>{complaints}</a> : complaints}.
      </p>
      {world.legal?.docscpNo ? <p className="mono">E-commerce registration {world.legal.docscpNo}</p> : null}
    </section>
  );
}
