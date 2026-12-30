/**
 * The way into a store that has photographed people in its clothes (ADR 0042, 0044): a
 * line of them walking up out of the distance, one right in front of you, the sun rising
 * behind them. The room takes its colour from what that one is wearing, and beside them is
 * what it is, what it costs, how many are left, and the way to have it.
 *
 * Server-rendered as CSS 3D from src/scenes/looks/plan.js, so they are there on the
 * first paint, with or without JavaScript, and every one is a link to what they wear.
 * The engine adds the walk and, where the device can, the depth, shadows and light.
 * Every person and every garment is a photograph, as taken (laws 4 and 7).
 */

import Link from "next/link";
import { Fragment } from "react";
import { LeftNow } from "@/features/dock/LeftNow.jsx";
import { EYE, FRAME, HILLS, LooksEngine, placeOf, ridge, ROOM, standAt, SUN, toneOf, WIDE } from "@/scenes/looks/index.js";
import { sized } from "@/ui/img.js";
import { Price } from "@/ui/Price.jsx";
import { Arrow } from "./Rail.jsx";
import styles from "./Looks.module.css";

/** @typedef {import("@/lib/contracts.js").PieceDTO} PieceDTO */

const vars = (/** @type {Record<string, string | number>} */ v) => /** @type {any} */ (v);

/** One hill as an SVG path, 1000 wide and 100 high. @param {number} seed */
const hill = (seed) => {
  const tops = ridge(seed, 90);
  return `M0 100L${tops.map((h, i) => `${((i / (tops.length - 1)) * 1000).toFixed(1)} ${(100 - h * 96).toFixed(1)}`).join("L")}L1000 100Z`;
};

/** @param {{ world: import("@/worlds/schema.js").World, looks: PieceDTO[] }} props at least LINE.least of them (src/lib/rack-data.js) */
export function Looks({ world, looks }) {
  const n = looks.length;
  const { ground, ink } = world.tokens;
  const tones = looks.map((p) => toneOf(p.colours[0]?.hex ?? world.tokens.stone, ground, ink));

  return (
    <section
      className={styles.hero}
      data-looks
      aria-label="New in the shop"
      style={vars({ "--eye": EYE.y, "--away": EYE.away, "--photo-w": FRAME.w, "--photo-h": FRAME.h, "--photo-floor": FRAME.floor, "--sun-y": SUN.y, "--sun-r": SUN.r, "--hills": WIDE })}
    >
      {/* the room's colour, for the bar above it too; the engine moves it on */}
      <style>{`[data-looks],[data-bar]{--tone:${tones[0]};--room-share:${ROOM * 100}%}`}</style>
      <div className={styles.back} data-back aria-hidden="true">
        {HILLS.map((h, k) => (
          <Fragment key={h.seed}>
            <svg viewBox="0 0 1000 100" preserveAspectRatio="none" style={vars({ "--share": `${h.share * 100}%`, "--high": ((h.high * EYE.away) / (EYE.away - h.z)).toFixed(3) })}>
              <path d={hill(h.seed)} />
            </svg>
            {k === 0 ? (
              <div className={styles.sky}>
                <i className={styles.sun} style={vars({ "--sun-share": `${SUN.share * 100}%` })} data-sunrise />
              </div>
            ) : null}
          </Fragment>
        ))}
      </div>
      <div className={styles.canvas} data-canvas aria-hidden="true" />
      <span className={styles.metre} data-metre aria-hidden="true" />

      <div className={styles.stage} data-stage3d>
        <ul className={styles.line} data-scene>
          {looks.map((piece, i) => {
            const at = standAt(placeOf(i, 0, n), n);
            const photo = /** @type {import("@/lib/contracts.js").Worn} */ (piece.worn);
            const small = photo.small ?? sized(photo.url, 600);
            return (
              <li key={piece.slug} style={vars({ "--after": Math.abs(placeOf(i, 0, n)) })} data-gone={placeOf(i, 0, n) < -1 ? "" : undefined}>
                <Link
                  href={`/piece/${piece.slug}`}
                  data-look
                  data-name={piece.name}
                  data-colour={tones[i]}
                  data-on={i === 0 ? "" : undefined}
                  className={styles.person}
                  style={vars({ "--x": at.x.toFixed(4), "--z": at.z.toFixed(4), "--aside": `${at.turn}deg`, opacity: at.alpha, zIndex: Math.round(100 + at.z * 10) })}
                  aria-label={piece.name}
                  prefetch={false}
                  draggable={false}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- plain <img>, untouched (law 4); also the scene's texture */}
                  <img src={small} srcSet={`${small} 600w, ${sized(photo.url, 900)} ${photo.w ?? 900}w`} sizes="(max-width: 63.99rem) 62vw, 60vh" alt="" width={photo.w ?? 960} height={photo.h ?? 1240} decoding="async" fetchPriority={i === 0 ? "high" : "low"} draggable={false} />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <div className={styles.say}>
        <h1 className={styles.words}>{world.coverLine ?? "Be the one they look at."}</h1>
        <div className={styles.deal}>
          {looks.map((piece, i) => (
            <div key={piece.slug} className={styles.tag} data-tag data-on={i === 0 ? "" : undefined}>
              <h2 className={styles.piece}>{piece.name}</h2>
              <p className={styles.price}>
                <Price amount={piece.price} compareAt={piece.compareAt} vat={world.commerce.vat} />
              </p>
              <p className={styles.left}>
                <LeftNow slug={piece.slug} sizes={piece.sizes.map((s) => s.label)} named={Object.fromEntries(piece.variants.map((v) => [v.id, piece.sizes.find((s) => s.code === v.size)?.label ?? v.size ?? ""]))} />
              </p>
              <Link href={`/piece/${piece.slug}`} className={styles.go} aria-label={`Make it yours: ${piece.name}`} prefetch={false}>
                Make it yours
              </Link>
            </div>
          ))}
          <Link href="/shop" data-rail="rails" className={styles.all}>
            See everything
          </Link>
          <p className={styles.steps}>
            <button type="button" data-prev aria-label="Previous outfit">
              <Arrow d="M15 5L8 12l7 7" />
            </button>
            <button type="button" data-next aria-label="Next outfit">
              <Arrow d="M9 5l7 7-7 7" />
            </button>
            <button type="button" data-pause aria-label="Stop the line" hidden>
              <Arrow d="M9 6v12M15 6v12" />
            </button>
          </p>
        </div>
      </div>
      <LooksEngine />
    </section>
  );
}
