/**
 * The home walk for B, "The Shutter" (STORYBOARD §1), rendered from the
 * story manifest (beats, plates, stations) and world data. Every block is
 * DOM over plates; commerce never leaves the DOM (law 5).
 *
 * The order comes from the store's profile (BIBLE §10); streetwear walks
 * street (B0–B2) → door (B3) → rail ×2 (B4–B5) → up close (B5b) → index (B6)
 * → roof (B7) → loop (B8) → footer (B9, in the layout). Traditional moves
 * the index first and adds the tailor's table (B4a) between the rails.
 */

import Link from "next/link";
import { codNote, feeText, mainZone } from "@/lib/delivery.js";
import { formatNPR } from "@/lib/npr.js";
import { AnchoredRect, Block, Engine, Plate, StationBar, Tint, Walk, walkStyles } from "@/scenes/index.js";
import { AtelierTable } from "@/sections/AtelierTable.jsx";
import { IndexList } from "@/sections/IndexList.jsx";
import { ShopStatus } from "@/sections/ShopStatus.jsx";
import { Station } from "@/sections/Station.jsx";
import { VisitCard } from "@/sections/VisitCard.jsx";
import { Price } from "@/ui/Price.jsx";
import { coverLine, loopLine, shutterCaptions } from "@/worlds/copy.js";
import { ROOF_PUSH } from "@/worlds/stories/b-shutter/beats.js";
import { CROPS, K01, PLATES } from "@/worlds/stories/b-shutter/plates.js";
import { SKY_TINT } from "@/worlds/stories/b-shutter/index.js";
import { STATIONS } from "@/worlds/stories/b-shutter/stations.js";
import { imgSources, sized } from "@/ui/img.js";
import styles from "./HomeWalk.module.css";

/** @typedef {import("@/lib/contracts.js").PieceDTO} PieceDTO */
/** @typedef {import("@/worlds/stories/b-shutter/beats.js").ResolvedBlock<PieceDTO>} RBlock */

const INDEX_ROWS = 7;

/** The roof's plates and shop photo start loading three blocks ahead: from the last rail station, ≈ 70% of the rail section (BIBLE §7 step 7). */
const ROOF_LEAD = 3;

/**
 * Share of a block's scroll spent on its move (the rest is the hold).
 * @param {number} rise Screens.
 * @param {number} len Screens.
 */
const share = (rise, len) => String(Math.round((rise / len) * 1000) / 1000);

/** @typedef {Record<string, import("@/worlds/stories/plate-manifest.js").PlateSrc>} PlateSrcs */
/** @typedef {import("@/worlds/stories/b-shutter/profiles.js").Threshold} Threshold */

/**
 * A plate with its real still when the manifest has one (ADR 0016).
 * @param {string} id
 * @param {PlateSrcs} srcs
 */
const plateOf = (id, srcs) => (srcs[id] ? { ...PLATES[id], src: srcs[id] } : PLATES[id]);

/**
 * The K01 street: interior plate, the shop front (rolled shutter or folding
 * doors, by threshold), the night tint, then the DOM signboard above the tint.
 * @param {{ world: import("@/worlds/schema.js").World, uid: string, srcs: PlateSrcs,
 *           load: import("@/scenes/index.js").PlateLoad, threshold: Threshold }} props
 */
function Street({ world, uid, srcs, load, threshold }) {
  return (
    <>
      <Plate plate={plateOf("P1", srcs)} crops={CROPS.street} uid={`${uid}-p1`} load={load} />
      <Plate plate={plateOf("P2", srcs)} crops={CROPS.street} uid={`${uid}-p2`} load={load} fold={threshold === "fold"} />
      <Tint caps={SKY_TINT} />
      {/* after the tint: her name is never tinted (BIBLE §4) */}
      <AnchoredRect rect={K01.board} crops={CROPS.street} className={styles.board}>
        <span className={styles.boardName} data-signboard>
          {world.brand.name}
        </span>
      </AnchoredRect>
    </>
  );
}

/**
 * Loading order (BIBLE §7): P1 + P2 are the LCP (high); the hero's plate and
 * cut-out load right after (eager, low) once real plates exist (before that
 * the cut-out is the largest image, so it stays high); everything else waits
 * for the engine's station-entry prefetch (lazy, data-lead).
 * @param {{ blocks: RBlock[], world: import("@/worlds/schema.js").World, host: string,
 *           hero: PieceDTO | null, collection: import("@/lib/contracts.js").CollectionDTO | null,
 *           plateSrcs?: PlateSrcs, threshold?: Threshold }} props
 */
export function HomeWalk({ blocks, world, host, hero, collection, plateSrcs = {}, threshold = "roll-up" }) {
  const realPlates = Boolean(plateSrcs.P1);
  const shop = world.locations[0];
  const zone = mainZone(world.delivery?.zones);
  const thumb = hero?.cutout ?? hero?.images[0] ?? null;
  const caption = shutterCaptions(world);
  const stationCount = collection?.pieces.length ?? 0;

  return (
    <Walk>
      {blocks.map((block) => {
        const { index } = block;
        if (block.kind === "street") {
          const rise = /** @type {{ open: number, closed: number }} */ (block.rise);
          return (
            <Block
              key={block.id}
              block={block}
              index={index}
              vars={{ "--span-open": share(rise.open, block.len), "--span-closed": share(rise.closed, block.len) }}
              openAt={rise.open / block.len}
              threshold={threshold}
              stage={<Street world={world} uid={block.id} srcs={plateSrcs} load="high" threshold={threshold} />}
            >
              <AnchoredRect rect={K01.opening} crops={CROPS.street} className={`${styles.caption} ${walkStyles.after}`}>
                <span className="mono" data-when="open">
                  {caption.open}
                </span>
                <span className="mono" data-when="closed-later">
                  {caption.closed}
                </span>
                <span className="mono" data-when="closed">
                  {caption.closed}
                </span>
              </AnchoredRect>
              <section className={`frame ${styles.band}`} aria-labelledby="cover">
                <ShopStatus location={shop} />
                <h1 id="cover" className={styles.cover}>
                  {coverLine(world)}
                </h1>
                {hero ? (
                  <a href="#door" className={styles.door}>
                    <span className={styles.thumb} aria-hidden="true">
                      {/* eslint-disable-next-line @next/next/no-img-element -- the hero's own cut-out, untinted */}
                      {thumb ? <img src={sized(thumb.url, 400)} alt="" loading="eager" /> : null}
                    </span>
                    <span className={styles.doorText}>
                      <span className="mono">On the door</span>
                      <span className={styles.doorName}>{hero.name}</span>
                      <Price amount={hero.price} note={codNote(world.delivery?.zones)} vat={world.commerce.vat} />
                    </span>
                  </a>
                ) : null}
                {hero ? (
                  <a href="#door" className={styles.straight}>
                    Straight to the clothes ↓
                  </a>
                ) : null}
                <p className={`mono ${styles.cue}`}>or scroll to open the shutter</p>
                {zone ? (
                  <p className="mono">
                    {zone.short ?? zone.label} delivery {feeText(zone).replace("From", "from")} · {zone.eta}
                  </p>
                ) : null}
              </section>
            </Block>
          );
        }

        if (block.kind === "station" && block.piece) {
          const spec = STATIONS[block.station ?? "door"];
          const isHero = block.slot === "hero";
          const slug = block.piece.slug;
          const pos = (collection?.pieces.findIndex((p) => p.slug === slug) ?? -1) + 1;
          const pad = (/** @type {number} */ v) => String(v).padStart(2, "0");
          const label = isHero || !pos ? "On the door" : `${pad(pos)}/${pad(stationCount)} · The rail`;
          return (
            <Block
              key={block.id}
              block={block}
              index={index}
              slot={isHero ? "hero" : undefined}
              announce={`${isHero ? "On the door" : "On the rail"}: ${block.piece.name}, ${formatNPR(block.piece.price)}.`}
              stage={
                <>
                  <Plate plate={plateOf(spec.plate, plateSrcs)} crops={CROPS[spec.crop]} uid={block.id} load={isHero ? "soon" : "lazy"} />
                  <StationBar station={spec} />
                </>
              }
            >
              <Station
                id={isHero ? "door" : undefined}
                piece={block.piece}
                world={world}
                host={host}
                indexLabel={label}
                station={spec.id}
                pose={block.pose ?? 0}
                priority={isHero ? (realPlates ? "soon" : true) : false}
                inWalk
              />
            </Block>
          );
        }

        if (block.kind === "cut" && block.content === "detail" && hero) {
          const strip = (
            <div className={styles.strip}>
              {hero.details.slice(0, 3).map((d) => (
                <figure key={d.url}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- owner's detail still, untinted */}
                  <img {...imgSources(d.url, "(max-width: 63.99rem) 100vw, 33vw")} alt={d.alt} loading="lazy" decoding="async" />
                  {d.caption ? <figcaption className="mono">{d.caption}</figcaption> : null}
                </figure>
              ))}
            </div>
          );
          const back = (
            <p>
              <a href="#door" className={styles.more}>
                Back to the door ↑
              </a>
            </p>
          );
          const title = <h2 className={styles.cutTitle}>Up close: {hero.name}</h2>;
          return (
            <Block key={block.id} block={block} index={index} label={`Up close: ${hero.name}`}>
              {block.recipe === "offset-3-9" ? (
                // formal: the name holds columns 1–3, the details run 4–12
                <section className={`frame offset-3-9 ${styles.cutBody}`}>
                  <div>{title}</div>
                  <div>
                    {strip}
                    {back}
                  </div>
                </section>
              ) : (
                <section className={`frame ${styles.cutBody}`}>
                  {title}
                  {strip}
                  {back}
                </section>
              )}
            </Block>
          );
        }

        if (block.kind === "cut" && block.content === "atelier") {
          return (
            <Block key={block.id} block={block} index={index} label="The tailor's table">
              <AtelierTable world={world} uid={block.id} src={plateSrcs.P7} more={{ href: "/atelier", label: "The tailor →" }} />
            </Block>
          );
        }

        if (block.kind === "cut" && block.content === "index" && collection) {
          return (
            <Block key={block.id} block={block} index={index}>
              <section className={`frame ${styles.cutBody}`} aria-labelledby="rail">
                <p className="mono">
                  Sold by {world.legal?.name ?? world.brand.name}
                  {world.legal?.pan ? ` · PAN ${world.legal.pan}` : ""}
                </p>
                <h2 id="rail" className={styles.cutTitle}>
                  {collection.name}
                </h2>
                <IndexList pieces={collection.pieces.slice(0, INDEX_ROWS)} />
                <p>
                  <Link href={`/collection/${collection.slug}`} className={styles.more}>
                    All {collection.pieces.length} on the rail →
                  </Link>
                </p>
              </section>
            </Block>
          );
        }

        if (block.kind === "roof") {
          const rise = /** @type {number} */ (block.rise);
          return (
            <Block
              key={block.id}
              block={block}
              index={index}
              vars={{ "--span": share(rise, block.len) }}
              lead={ROOF_LEAD}
              stage={
                <>
                  <Plate plate={plateOf("P5", plateSrcs)} crops={CROPS.street} uid={`${block.id}-p5`} push={ROOF_PUSH.P5} />
                  <Plate plate={plateOf("P6", plateSrcs)} crops={CROPS.street} uid={`${block.id}-p6`} push={ROOF_PUSH.P6} />
                  <Tint caps={SKY_TINT} />
                </>
              }
            >
              <section className={`${styles.visit} ${walkStyles.after}`} aria-label="The shop">
                <VisitCard world={world} location={shop} primary headingLevel={2} compact title="Same clothes, in person." />
              </section>
            </Block>
          );
        }

        if (block.kind === "loop") {
          const line = loopLine(world);
          return (
            <Block
              key={block.id}
              block={block}
              index={index}
              threshold={threshold}
              stage={<Street world={world} uid={block.id} srcs={plateSrcs} load="lazy" threshold={threshold} />}
            >
              <section className={`frame ${styles.loopBody}`} aria-label="Closing time">
                {line ? <p className={styles.loopLine}>{line}</p> : null}
                {world.rooms?.atelier?.enabled ? <p className="mono">Cut and sewn in {shop.city}.</p> : null}
              </section>
            </Block>
          );
        }
        return null;
      })}
      <Engine />
    </Walk>
  );
}
