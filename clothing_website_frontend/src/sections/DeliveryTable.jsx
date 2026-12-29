/**
 * Delivery by zone, from world data: fee (tax-inclusive), days, COD.
 * Renders nothing when the owner has set no zones (no invented promise).
 */

import { feeText } from "@/lib/delivery.js";
import styles from "./Details.module.css";

/** @param {{ zones: import("@/worlds/schema.js").DeliveryZone[] | undefined, payFirst?: "delivery" | null }} props payFirst: the fee is paid by QR code when ordering (ADR 0038) */
export function DeliveryTable({ zones, payFirst = null }) {
  if (!zones?.length) return null;
  return (
    <table className={styles.table}>
      <caption className="visually-hidden">Delivery by zone</caption>
      <thead>
        <tr>
          <th scope="col">Where</th>
          <th scope="col">Fee</th>
          <th scope="col">Days</th>
          <th scope="col">Cash on delivery</th>
        </tr>
      </thead>
      <tbody>
        {zones.map((z) => (
          <tr key={z.code}>
            <th scope="row">
              {z.label}
              {z.labelNe ? (
                <span lang="ne" className={styles.ne}>
                  {z.labelNe}
                </span>
              ) : null}
            </th>
            <td>{feeText(z)}</td>
            <td>{z.eta}</td>
            <td>{z.cod ? (payFirst ? "Yes, after paying the fee" : "Yes") : "No, pay first"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
