/**
 * The Rack as a store's home (ADR 0023, 0024): the kinds of clothes by name,
 * then one rail per kind in one quiet room (a turning table for what can't hang,
 * ADR 0030; a big wheel for shoes, ADR 0031), then how it gets to you.
 * Ordinary page scroll; nothing is pinned.
 */

import { DeliveryTable } from "@/sections/DeliveryTable.jsx";
import { VisitCard } from "@/sections/VisitCard.jsx";
import { Closet, closetPieces } from "./Closet.jsx";
import { Looks } from "./Looks.jsx";
import { KindsNav } from "./KindsNav.jsx";
import { Orbit } from "./Orbit.jsx";
import { Rail } from "./Rail.jsx";
import { Table } from "./Table.jsx";
import styles from "./RackHome.module.css";

/**
 * @param {{ world: import("@/worlds/schema.js").World, host: string,
 *           departments: import("@/lib/rack-data.js").StockedDepartment[], looks: import("@/lib/contracts.js").PieceDTO[] }} props
 *   looks = people photographed in the clothes: with enough of them the home opens on them (ADR 0042), else on the closet (ADR 0041)
 */
export function RackHome({ world, host, departments, looks }) {
  const closet = !looks.length && closetPieces(departments).length > 0;
  const opens = looks.length > 0 || closet;
  return (
    <>
      {looks.length ? <Looks world={world} looks={looks} /> : null}
      {closet ? <Closet world={world} departments={departments} /> : null}
      {opens ? null : <h1 className="visually-hidden">{world.brand.name}</h1>}
      <KindsNav name={world.brand.name} mark={world.brand.mark} kinds={departments.map(({ id, name, path }) => ({ id, name, path }))} />

      {departments.map((d, i) => {
        const Stage = d.wheel ? Orbit : d.stands ? Table : Rail;
        return <Stage key={d.id} department={d} world={world} host={host} side={i % 2 ? "right" : "left"} first={i === 0 && !opens} />;
      })}

      <section id="delivery" className={styles.end} aria-label="Delivery and the shop">
        <div className={styles.delivery}>
          <h2 className={styles.title}>To your door</h2>
          <DeliveryTable zones={world.delivery?.zones} payFirst={world.commerce.payFirst} />
        </div>
        <VisitCard world={world} location={world.locations[0]} primary title="Or come try it on" />
      </section>
    </>
  );
}
