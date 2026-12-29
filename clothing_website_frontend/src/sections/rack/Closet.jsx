/**
 * The way into a Rack store (ADR 0041): its closet, standing open between the
 * words of its name, with its own clothes in it. One garment of each kind, held
 * out towards you one at a time; shoes on the floor, bags and hats on the shelf.
 *
 * Server-rendered as CSS 3D from the measurements in src/scenes/closet/plan.js, so
 * the doors swing open on the first paint, with or without JavaScript. The engine
 * adds the hands (drag, arrows, leaning) and, where the device can, the light.
 * Nothing here is drawn or generated but furniture: every garment is the store's photo (law 7).
 */

import Link from "next/link";
import { ClosetEngine, DOOR, EYE, hangAt, HANGING, PHOTO, placeOf, row, SHELL } from "@/scenes/closet/index.js";
import { widthOf } from "@/lib/letters.js";
import { sized } from "@/ui/img.js";
import { Price } from "@/ui/Price.jsx";
import { Arrow, two } from "./Rail.jsx";
import styles from "./Closet.module.css";

/** @typedef {import("@/lib/rack-data.js").StockedDepartment} Kind */

/** Fewer garments than this don't fill a closet; the store then opens on its first rail. */
const ENOUGH = 3;

/**
 * One garment of each kind first, then more of the fullest kinds.
 * @param {Kind[]} kinds
 * @returns {{ piece: import("@/lib/contracts.js").PieceDTO, kind: string }[]}
 */
export function closetPieces(kinds) {
  const hanging = kinds.filter((k) => !k.stands).map((k) => k.pieces.filter((p) => p.cutout).map((piece) => ({ piece, kind: k.name })));
  const out = [];
  for (let turn = 0; out.length < HANGING && hanging.some((k) => k[turn]); turn++) for (const k of hanging) if (k[turn] && out.length < HANGING) out.push(k[turn]);
  return out.length < ENOUGH ? [] : out;
}

const vars = (/** @type {Record<string, string | number>} */ v) => /** @type {any} */ (v);

/** The lattice as a picture, for the CSS doors: the same strips, plain. @param {{ w: number, h: number }} props */
function Weave({ w, h }) {
  const cell = DOOR.gap * Math.SQRT2 * 1000;
  return (
    <svg className={styles.weave} viewBox={`0 0 ${w * 1000} ${h * 1000}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <pattern id="closet-weave" width={cell} height={cell} patternUnits="userSpaceOnUse" x={(w * 1000) / 2} y={(h * 1000) / 2}>
          <path d={`M0 ${cell / 2}L${cell / 2} 0L${cell} ${cell / 2}L${cell / 2} ${cell}Z`} fill="none" stroke="currentColor" strokeWidth={DOOR.strip * 1000} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#closet-weave)" />
    </svg>
  );
}

/** @param {{ side: "left" | "right" }} props */
function Door({ side }) {
  const w = DOOR.w - 2 * DOOR.frame;
  const h = DOOR.h - DOOR.panel - 3 * DOOR.frame;
  return (
    <div className={styles.door} data-door data-side={side} aria-hidden="true">
      <Weave w={w} h={h} />
      <i className={styles.panel} />
      <i className={styles.ring} />
    </div>
  );
}

/** A photo standing on the floor or the shelf. @param {{ kind: Kind, y: number, z: number, size: number, apart: number, most: number }} props */
function Standing({ kind, y, z, size, apart, most }) {
  const pieces = kind.pieces.filter((p) => p.cutout).slice(0, most);
  const at = row(pieces.length, apart);
  return (
    <Link href={`/#${kind.id}`} className={styles.stands} aria-label={`${kind.name}: see them all`} prefetch={false} draggable={false}>
      {pieces.map((p, i) => {
        const cut = /** @type {import("@/lib/contracts.js").Cutout} */ (p.cutout);
        const turn = [9, -6, 7][i % 3];
        return (
          <span key={p.slug} data-stands data-x={at[i]} data-y={y} data-z={z} data-w={size} data-turn={turn} style={vars({ "--x": at[i], "--y": y, "--z": z, "--w": size, "--aside": `${turn}deg` })}>
            {/* eslint-disable-next-line @next/next/no-img-element -- plain <img>, untouched (law 4) */}
            <img src={cut.small ?? sized(cut.url, 400)} alt="" width={cut.w ?? 1200} height={cut.h ?? 1200} decoding="async" fetchPriority="low" draggable={false} />
          </span>
        );
      })}
    </Link>
  );
}

/**
 * @param {{ world: import("@/worlds/schema.js").World, departments: Kind[] }} props
 * @returns {React.ReactNode} null for a store with too few cut-out photos to fill it
 */
export function Closet({ world, departments }) {
  const hung = closetPieces(departments);
  if (!hung.length) return null;
  const n = hung.length;
  const words = world.brand.name.split(" ");
  const cut = Math.ceil(words.length / 2);
  const halves = [words.slice(0, cut).join(" "), words.slice(cut).join(" ")];
  const shoes = departments.find((d) => d.wheel);
  const bags = departments.find((d) => d.stands && !d.wheel);
  const count = departments.reduce((sum, d) => sum + d.pieces.length + d.unhung.length, 0);
  const shop = world.locations[0];
  const soon = world.delivery?.zones?.[0];

  return (
    <section
      className={styles.hero}
      data-closet
      aria-label={`${world.brand.name}, the closet`}
      style={vars({ "--wide": Math.max(...halves.map((w) => widthOf(w, -0.05))), "--shell-w": SHELL.w, "--shell-h": SHELL.h, "--shell-d": SHELL.d, "--board": SHELL.board, "--plinth": SHELL.plinth, "--crown": SHELL.crown, "--shelf": SHELL.shelf, "--rod": SHELL.rod, "--rod-at": SHELL.rodAt, "--door-w": DOOR.w, "--door-h": DOOR.h, "--frame": DOOR.frame, "--panel": DOOR.panel, "--eye": EYE.y, "--away": EYE.away, "--photo-w": PHOTO.w, "--photo-h": PHOTO.h, "--yaw": `${EYE.yaw}deg`, "--doors": `${DOOR.open}deg` })}
    >
      <h1 className={styles.name}>
        <span>{halves[0]}</span> <span>{halves[1]}</span>
      </h1>
      <div className={styles.canvas} data-canvas aria-hidden="true" />
      <span className={styles.metre} data-metre aria-hidden="true" />

      <div className={styles.stage} data-stage3d>
        <div className={styles.scene} data-scene>
          <div className={styles.shell} aria-hidden="true">
            <i data-face="foot" />
            <i data-face="back" />
            <i data-face="left" />
            <i data-face="right" />
            <i data-face="top" />
            <i data-face="floor" />
            <i data-face="shelf" />
            <i data-face="lip" />
            <i data-face="rim" />
            <i data-face="plinth" />
            <i data-face="crown" />
            <i data-face="slab" />
            <i data-face="rod" />
          </div>
          {bags ? <Standing kind={bags} y={SHELL.shelf + 0.013} z={-0.34} size={0.36} apart={0.46} most={3} /> : null}
          {shoes ? <Standing kind={shoes} y={SHELL.plinth + SHELL.board} z={-0.2} size={0.42} apart={0.48} most={3} /> : null}
          <ul className={styles.hung}>
            {hung.map(({ piece, kind }, i) => {
              const at = hangAt(placeOf(i, 0, n), n);
              const photo = /** @type {import("@/lib/contracts.js").Cutout} */ (piece.cutout);
              return (
                <li key={piece.slug}>
                  <Link
                    href={`/piece/${piece.slug}`}
                    data-hung
                    data-name={piece.name}
                    data-on={i === 0 ? "" : undefined}
                    className={styles.garment}
                    style={vars({ "--x": at.x.toFixed(4), "--z": at.z.toFixed(4), "--aside": `${at.turn}deg`, opacity: at.alpha })}
                    aria-label={`${piece.name}, ${kind}`}
                    prefetch={false}
                    draggable={false}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- plain <img>, untouched (law 4); also the lit closet's texture */}
                    <img src={photo.small ?? sized(photo.url, 600)} alt="" width={photo.w ?? 1200} height={photo.h ?? 1500} decoding="async" fetchPriority={i === 0 ? "high" : "low"} draggable={false} />
                  </Link>
                </li>
              );
            })}
          </ul>
          <Door side="left" />
          <Door side="right" />
        </div>
      </div>

      <div className={styles.say}>
        <p className={styles.line}>
          {world.coverLine ?? (
            <>
              {count} pieces, one closet. Try them on in {shop.street.replace(/ (?:road|marg|street)$/i, "")}
              {soon ? (
                <>
                  , or have them at your door in <span className={styles.whole}>{soon.eta}.</span>
                </>
              ) : (
                "."
              )}
            </>
          )}
        </p>
        <p className={styles.ways}>
          <a href="#rails" className={styles.go}>
            Shop the closet
          </a>
          <Link href="/visit" className={styles.visit}>
            Visit the shop
          </Link>
        </p>
      </div>

      <div className={styles.held}>
        <div className={styles.tags}>
          {hung.map(({ piece, kind }, i) => (
            <div key={piece.slug} className={styles.tag} data-tag data-on={i === 0 ? "" : undefined}>
              <p className={styles.kind}>
                {two(i + 1)} / {two(n)} <span>{kind}</span>
              </p>
              <h2 className={styles.piece}>
                <Link href={`/piece/${piece.slug}`} prefetch={false}>
                  {piece.name}
                </Link>
              </h2>
              <p className={styles.price}>
                <Price amount={piece.price} compareAt={piece.compareAt} vat={world.commerce.vat} />
              </p>
            </div>
          ))}
        </div>
        <p className={styles.steps}>
          <button type="button" data-prev aria-label="Previous garment">
            <Arrow d="M15 5L8 12l7 7" />
          </button>
          <button type="button" data-next aria-label="Next garment">
            <Arrow d="M9 5l7 7-7 7" />
          </button>
        </p>
      </div>
      <ClosetEngine />
    </section>
  );
}
