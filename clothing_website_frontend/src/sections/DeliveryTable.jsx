/**
 * Delivery by zone, from world data: fee (tax-inclusive), days, COD.
 * Renders nothing when the owner has set no zones (no invented promise).
 */

import { formatNPR } from "@/lib/npr.js";
import styles from "./Details.module.css";

/** @param {{ zones: import("@/worlds/schema.js").DeliveryZone[] | undefined }} props */
export function DeliveryTable({ zones }) {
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
            <td>{formatNPR(z.fee)}</td>
            <td>{z.eta}</td>
            <td>{z.cod ? "Yes" : "No, pay first"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
