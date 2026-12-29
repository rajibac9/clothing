/**
 * The Rack as a store's home (ADR 0023, 0024): the kinds of clothes by name,
 * then one rail per kind in one quiet room (a turning table for what can't hang,
 * ADR 0030; a big wheel for shoes, ADR 0031), then how it gets to you.
 * Ordinary page scroll; nothing is pinned.
 */

import { DeliveryTable } from "@/sections/DeliveryTable.jsx";
import { VisitCard } from "@/sections/VisitCard.jsx";
import { Closet, closetPieces } from "./Closet.jsx";
import { KindsNav } from "./KindsNav.jsx";
import { Orbit } from "./Orbit.jsx";
import { Rail } from "./Rail.jsx";
import { Table } from "./Table.jsx";
import styles from "./RackHome.module.css";

/**
 * @param {{ world: import("@/worlds/schema.js").World, host: string,
 *           departments: import("@/lib/rack-data.js").StockedDepartment[] }} props
 */
export function RackHome({ world, host, departments }) {
  const opens = closetPieces(departments).length > 0;
  return (
    <>
      {opens ? <Closet world={world} departments={departments} /> : <h1 className="visually-hidden">{world.brand.name}</h1>}
      <KindsNav name={world.brand.name} kinds={departments.map(({ id, name }) => ({ id, name }))} />

      {departments.map((d, i) => {
        const Stage = d.wheel ? Orbit : d.stands ? Table : Rail;
        return <Stage key={d.id} department={d} world={world} host={host} side={i % 2 ? "right" : "left"} first={i === 0 && !opens} />;
      })}

      <section id="delivery" className={styles.end} aria-label="Delivery and the shop">
        <div className={styles.delivery}>
          <h2 className={styles.title}>To your door</h2>
          <DeliveryTable zones={world.delivery?.zones} payFirst={world.commerce.payFirst} />
          <p>
            Returns within {world.policy.returnDays} days of delivery.
          </p>
        </div>
        <VisitCard world={world} location={world.locations[0]} primary title="Or come try it on" />
      </section>
    </>
  );
}
