/**
 * Below the buy screen on /piece: detail stills, the owner's notes, fit and
 * size chart, delivery. Hard cuts between blocks; nothing here is needed to buy.
 */

import { DeliveryTable } from "./DeliveryTable.jsx";
import { imgSources } from "@/ui/img.js";
import styles from "./Details.module.css";

/**
 * @param {{ piece: import("@/lib/contracts.js").PieceDTO, world: import("@/worlds/schema.js").World }} props
 */
export function PieceDetails({ piece, world }) {
  const { notes } = piece;
  const someGone = piece.variants.some((v) => v.status === "out_of_stock");
  const chart = notes.fit?.chart ?? null;
  const columns = chart ? [...new Set(chart.rows.flatMap((r) => Object.keys(r)))] : [];

  const back = piece.cutout?.back ?? null;

  return (
    <div className={styles.details}>
      {/* the back is seen on the hanger, with Front | Back; only without JavaScript, where nothing turns, is it a picture here */}
      {back ? (
        <noscript>
          <div className={styles.strip}>
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element -- same reason as Station */}
              <img {...imgSources(back, "(max-width: 63.99rem) 60vw, 22rem")} alt={`${piece.name} from behind`} loading="lazy" decoding="async" />
              <figcaption className="mono">Back</figcaption>
            </figure>
          </div>
        </noscript>
      ) : null}
      {piece.details.length ? (
        <section aria-label="Details" className={styles.strip}>
          {piece.details.map((d) => (
            <figure key={d.url}>
              {/* eslint-disable-next-line @next/next/no-img-element -- same reason as Station */}
              <img {...imgSources(d.url, "(max-width: 63.99rem) 100vw, 33vw")} alt={d.alt} loading="lazy" decoding="async" />
              {d.caption ? <figcaption className="mono">{d.caption}</figcaption> : null}
            </figure>
          ))}
        </section>
      ) : null}

      <section className={`frame offset-3-9 ${styles.block}`} aria-labelledby="about">
        <h2 id="about" className="mono">
          The piece
        </h2>
        <div className={styles.prose}>
          {piece.nameNe ? (
            <p lang="ne" className={styles.lede}>
              {piece.nameNe}
            </p>
          ) : null}
          {notes.plinth ? <p className={styles.lede}>{notes.plinth}</p> : null}
          {(notes.about ?? "").split("\n").filter(Boolean).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
          <dl className={styles.facts}>
            {notes.fabric?.composition ? <Fact term="Fabric" value={notes.fabric.composition} /> : null}
            {notes.fabric?.gsm ? <Fact term="Weight" value={`${notes.fabric.gsm} gsm`} /> : null}
            {notes.fabric?.origin ? <Fact term="Made" value={notes.fabric.origin} /> : null}
            {notes.fit?.profile ? <Fact term="Fit" value={notes.fit.profile} /> : null}
            {notes.care ? <Fact term="Care" value={notes.care} /> : null}
          </dl>
          {notes.fit?.modelNote ? <p>{notes.fit.modelNote}</p> : null}
          {someGone && notes.fit?.sizeTipOut ? <p className={styles.tip}>{notes.fit.sizeTipOut}</p> : null}
        </div>
      </section>

      {chart ? (
        <section className={`frame offset-3-9 ${styles.block}`} aria-labelledby="sizes">
          <h2 id="sizes" className="mono">
            Size chart, {chart.unit}
          </h2>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c} scope="col">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {chart.rows.map((row, i) => (
                  <tr key={i}>
                    {columns.map((c, ci) =>
                      ci === 0 ? (
                        <th key={c} scope="row">
                          {String(row[c] ?? "")}
                        </th>
                      ) : (
                        <td key={c}>{String(row[c] ?? "")}</td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {world.delivery?.zones.length ? (
        <section className={`frame offset-3-9 ${styles.block}`} aria-labelledby="delivery">
          <h2 id="delivery" className="mono">
            Delivery
          </h2>
          <div className={styles.scroll}>
            <DeliveryTable zones={world.delivery.zones} payFirst={world.commerce.payFirst} />
          </div>
        </section>
      ) : null}
    </div>
  );
}

/** @param {{ term: string, value: string }} props */
function Fact({ term, value }) {
  return (
    <div>
      <dt className="mono">{term}</dt>
      <dd>{value}</dd>
    </div>
  );
}
