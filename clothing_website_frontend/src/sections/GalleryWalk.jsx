/**
 * Scenario A "The Gallery" demo (ADR 0019; A CHARTER, STORYBOARD). One piece
 * per arched niche; the camera walks the wall as you scroll.
 *
 * Server-rendered and complete on its own: a hero, one bay per piece (its
 * photo as a plain <img> and its dock: price, sizes, Add to Bag, WhatsApp),
 * and a closing line. That stacked page is what no-JS, no-WebGL and Save-Data
 * get (law 8). GalleryEngine upgrades it in place to the 3D walk: the room
 * is drawn behind, each <img> is pinned onto its frame on the wall, and the
 * active bay's label shows. The photo is never tinted or covered (law 4);
 * type is never laid over a print.
 *
 * T0 (ADR 0020; law 1): when the store has baked stills (`t0`), the stacked
 * page is the room too: each bay is one screen with its niche's still behind
 * the photo, the photo set exactly on the still's empty mount, and the hero
 * looks through an arch at the first bay. No JS needed; the live walk
 * replaces it when the room can draw.
 */

import Link from "next/link";
import { Dock } from "@/features/dock/Dock.jsx";
import { GalleryEngine, galleryHoldMid, galleryUnits, phonePrint, stillFor, stillVars } from "@/scenes/gallery/index.js";
import { preload } from "react-dom";
import { imgSources, sized } from "@/ui/img.js";
import styles from "./GalleryWalk.module.css";

const two = (/** @type {number} */ n) => String(n).padStart(2, "0");

/** The Gallery's one web font (research/fonts/newsreader.md); @font-face in GalleryWalk.module.css. */
const FONT = "/assets/fonts/newsreader-400-latin.woff2";

/**
 * The print's phone shape (path.js phonePrint; DESIGN_SYSTEM §4): its aspect
 * and how much of the screen width it may take. A wide photo is cropped, centred.
 * @param {number} aspect photo w / h
 */
function phoneVars(aspect) {
  const p = phonePrint(aspect);
  return { "--pa": p.aspect.toFixed(4), "--pcap": `${p.widthCap * 100}vw` };
}

/** Matches the CSS: the wide still above this, the narrow one below. */
const DESK = "(min-width: 640px) and (min-aspect-ratio: 4/5)";

/**
 * A baked still: desk or phone variant, AVIF first. Decorative (the room).
 * @param {{ still: import("@/scenes/gallery/t0.js").Still, eager: boolean, className: string }} props
 */
function Still({ still, eager, className }) {
  return (
    <picture className={className} aria-hidden="true">
      <source media={DESK} srcSet={still.desk.avif} type="image/avif" />
      <source media={DESK} srcSet={still.desk.webp} type="image/webp" />
      <source srcSet={still.phone.avif} type="image/avif" />
      {/* a baked plate, sized by CSS around the print */}
      <img src={still.phone.webp} alt="" loading={eager ? "eager" : "lazy"} decoding="async" />
    </picture>
  );
}

/**
 * @param {{ world: import("@/worlds/schema.js").World, host: string,
 *           pieces: import("@/lib/contracts.js").PieceDTO[],
 *           rail: import("@/lib/contracts.js").CollectionRef | null,
 *           t0?: import("@/scenes/gallery/t0.js").T0 | null }} props
 */
export function GalleryWalk({ world, host, pieces, rail, t0 = null }) {
  const n = pieces.length;
  const vars = /** @type {Record<string, string>} */ ({
    "--units": String(galleryUnits(n)),
  });
  const aspects = pieces.map((piece) => {
    const img = piece.images[0];
    return img?.w && img?.h ? img.w / img.h : 2 / 3;
  });
  const stills = aspects.map((a) => stillFor(t0, a));
  const first = pieces[0]?.images[0];
  const heroStill = first ? stills[0] : null;
  preload(FONT, { as: "font", type: "font/woff2", crossOrigin: "anonymous" }); // only pages that render the Gallery
  return (
    <div
      className={styles.gallery}
      style={vars}
      data-gallery
      data-t0={heroStill ? "" : undefined}
    >
      <div className={styles.stage}>
        <header className={styles.hero}>
          {heroStill && first ? (
            // T0 opening: the first niche seen through an arch beside the type
            <div
              className={styles.t0Window}
              style={/** @type {any} */ ({ ...stillVars(heroStill), "--a": aspects[0].toFixed(4) })}
              aria-hidden="true"
            >
              <div className={styles.t0Frame}>
                <Still still={heroStill} eager className={styles.t0Still} />
                {/* eslint-disable-next-line @next/next/no-img-element -- the first print again (same file, no extra bytes), on its mount */}
                <img className={styles.t0Print} src={sized(first.url, 900)} alt="" decoding="async" />
              </div>
            </div>
          ) : null}
          <p className={`mono ${styles.kicker}`}>
            The Gallery · {two(n)} pieces
          </p>
          <h1 className={styles.cover}>{world.brand.name}</h1>
          {world.brand.nameNe ? (
            <p className={styles.coverNe} lang="ne">
              {world.brand.nameNe}
            </p>
          ) : null}
          <p className={styles.lede}>
            One piece to each arch. Every price is on the wall.
          </p>
          <p className={`mono ${styles.cue}`} aria-hidden="true">
            Scroll to walk in
          </p>
        </header>

        <div className={styles.room} data-room>
          <div className={styles.canvas} data-canvas aria-hidden="true" />
          <ol className={styles.bays} aria-label="The pieces">
            {pieces.map((piece, i) => {
              const img = piece.images[0];
              const aspect = aspects[i];
              const still = img ? stills[i] : null;
              return (
                <li
                  key={piece.slug}
                  className={styles.bay}
                  data-bay={i}
                  data-aspect={aspect.toFixed(4)}
                  data-name={piece.name}
                  data-slug={piece.slug}
                  data-still={still ? "" : undefined}
                  style={/** @type {any} */ ({ "--a": aspect.toFixed(4), ...phoneVars(aspect), ...(still ? stillVars(still) : {}) })}
                >
                  {still ? <Still still={still} eager={i === 0} className={styles.still} /> : null}
                  <figure className={styles.print} data-print>
                    <Link
                      href={`/piece/${piece.slug}`}
                      className={styles.printLink}
                    >
                      <span className="visually-hidden">
                        Details: {piece.name}
                      </span>
                      {img ? (
                        // eslint-disable-next-line @next/next/no-img-element -- plain <img>, pinned by CSS transform (ADR 0007)
                        <img
                          {...imgSources(img.url, "(max-width: 63.99rem) 86vw, 45vw")}
                          alt={img.alt || piece.name}
                          width={img.w ?? undefined}
                          height={img.h ?? undefined}
                          loading={i < 2 ? "eager" : "lazy"}
                          decoding="async"
                          data-garment-img
                        />
                      ) : null}
                      {img && piece.media.clipUrl ? (
                        // The piece's 5 s on-model film, ending on the photo above. No src
                        // here: the engine loads it near its bay, so no-JS, Save-Data and
                        // reduced motion never fetch it. Silent, decorative (the photo
                        // carries the alt text), never tinted (law 4).
                        <video
                          className={styles.clip}
                          data-clip={piece.media.clipUrl}
                          muted
                          playsInline
                          preload="none"
                          disablePictureInPicture
                          aria-hidden="true"
                          tabIndex={-1}
                        />
                      ) : null}
                    </Link>
                  </figure>
                  <div className={styles.label}>
                    <p className={`mono ${styles.no}`}>
                      No. {two(i + 1)}
                      {piece.collection ? ` · ${piece.collection.name}` : ""}
                    </p>
                    {img?.caption ? (
                      <p className={`mono ${styles.credit}`}>{img.caption}</p>
                    ) : null}
                    <Dock
                      piece={piece}
                      world={world}
                      host={host}
                      indexLabel={`${two(i + 1)} / ${two(n)}`}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <footer className={styles.outro}>
          <p className={styles.outroLine}>Every price is on the wall.</p>
          <p className={styles.outroLinks}>
            {rail ? (
              <Link href={`/collection/${rail.slug}`}>See the whole rail</Link>
            ) : null}
            <Link href="/visit">Visit the shop</Link>
          </p>
        </footer>

        <span className={styles.rail} aria-hidden="true">
          <span className={styles.railFill} />
        </span>
      </div>

      {pieces.map((p, i) => (
        <span
          key={p.slug}
          className={styles.snap}
          style={/** @type {any} */ ({ "--at": String(galleryHoldMid(i)) })}
          aria-hidden="true"
        />
      ))}
      <GalleryEngine />
    </div>
  );
}
