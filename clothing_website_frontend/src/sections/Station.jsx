/**
 * A station: one garment, one dock, one screen (MASTER_PROMPT §5, BIBLE §3).
 * Phone 390×780: garment box from railY (44 px) to the dock · dock 182.
 * The garment is a DOM <img> placed from the station manifest (x, railY,
 * desktop pose and caps); the plate behind it draws the wall. The shadow is
 * a separate layer behind the garment, cut from the garment's own alpha and
 * offset by the derived light (src/scenes/engine/shadow.js). The garment
 * image is never tinted, filtered or overlaid (law 4).
 */

import Link from "next/link";
import { ViewTransition } from "react";
import { Dock } from "@/features/dock/Dock.jsx";
import { desktopPose, lightLabel, litStation, STATIONS } from "@/worlds/stories/b-shutter/stations.js";
import { shadowOffsetViewport } from "@/scenes/index.js";
import { HangEngine } from "@/scenes/rack/index.js";
import { garmentShape, stands } from "@/lib/garment-kind.js";
import { Disc } from "@/sections/rack/Disc.jsx";
import { Circles, Shade } from "@/sections/rack/ShoeFloor.jsx";
import { imgSources, SHADOW_WIDTH, sized } from "@/ui/img.js";
import styles from "./Station.module.css";

/** One garment fills a phone screen; on a desktop it shares it with the dock. */
const SIZES = "(max-width: 63.99rem) 100vw, 50vw";

const pct = (/** @type {number} */ n) => `${Math.round(n * 10000) / 100}`;

/**
 * Inline custom properties for a station spec and pose.
 * @param {import("@/worlds/stories/b-shutter/stations.js").StationSpec} spec
 * @param {number} pose
 * @returns {{ vars: Record<string, string>, mirror: boolean }}
 */
export function stationVars(spec, pose) {
  const d = desktopPose(spec, pose);
  const sp = shadowOffsetViewport(spec, "phone");
  const sd = shadowOffsetViewport(spec, "desktop");
  return {
    mirror: d.x > 0.5,
    vars: {
      "--x": String(spec.anchor.phone.x),
      "--rail-y": String(spec.anchor.phone.railY),
      "--xd": String(d.x),
      "--rail-yd": String(d.railY),
      "--max-h": `${spec.garment.desktop.maxH}px`,
      "--max-w": `${spec.garment.desktop.maxW}px`,
      "--sx": `${pct(sp.x)}vw`,
      "--sy": `${pct(sp.y)}svh`,
      "--sxd": `${pct(sd.x)}vw`,
      "--syd": `${pct(sd.y)}svh`,
      "--shadow-o": `${Math.round(spec.shadow.opacity * 100)}%`,
    },
  };
}

/**
 * @param {{ piece: import("@/lib/contracts.js").PieceDTO, world: import("@/worlds/schema.js").World,
 *           host: string, indexLabel?: string | null, onPiecePage?: boolean,
 *           station?: keyof typeof STATIONS, pose?: number, inWalk?: boolean,
 *           priority?: boolean | "soon", id?: string, fullScreen?: boolean }} props
 *   priority: true = the LCP image (eager, high); "soon" = right after LCP (eager, low; BIBLE §7 step 3).
 */
export function Station({
  piece,
  world,
  host,
  indexLabel = null,
  onPiecePage = false,
  station = "door",
  pose = 0,
  inWalk = false,
  priority = false,
  id,
  fullScreen = false,
}) {
  // the store's dressing sets the light's softness and grazing (BIBLE §3 rev 1.2)
  const spec = litStation(STATIONS[station] ?? STATIONS.door, world.scene?.dressing);
  const { vars, mirror } = stationVars(spec, pose);
  const image = piece.cutout ?? piece.images[0] ?? null;
  const photo = image ? (
    // eslint-disable-next-line @next/next/no-img-element -- plain <img>: exact box control, no client JS
    <img
      {...imgSources(image.url, SIZES)}
      alt={image.alt || piece.name}
      width={image.w ?? undefined}
      height={image.h ?? undefined}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority === "soon" ? "low" : priority ? "high" : "auto"}
      decoding="async"
      data-garment-img
    />
  ) : (
    <span className={`mono ${styles.placeholder}`}>Photo coming · {piece.name}</span>
  );
  // Only a cut-out casts a wall shadow; a flat photo has no alpha to cut from.
  // At the Rack the piece hangs from the steel bar with its own soft shadow.
  const railed = world.story === "c-rack" && Boolean(piece.cutout);
  // what can't hang stands on the table (ADR 0030); a shoe has no back to turn to, only another side
  const standing = railed && stands(piece);
  // and a shoe floats over its shadow, as on the wheel it came from (ADR 0031)
  const floating = standing && garmentShape(piece.name, piece) === "footwear";
  const behind = onPiecePage && !standing ? piece.cutout?.back : null;
  const back = behind ? { ...imgSources(behind, SIZES), alt: `${image?.alt || piece.name}, from behind` } : null;
  // and it is the same garment as on the rail it came from: the browser carries it over (ADR 0026)
  const picture = railed ? (
    <ViewTransition name={`garment-${piece.slug}`} default="none" share="auto">
      {photo}
    </ViewTransition>
  ) : (
    photo
  );
  const soft = piece.cutout?.shadow ? sized(piece.cutout.shadow, 400) : null;
  const shadow = floating ? (
    <>
      <Circles />
      <Shade className={styles.shade} />
    </>
  ) : standing ? (
    <>
      <Disc />
      <span className={styles.touch} style={{ maskImage: `url("${piece.cutout?.shadow ?? sized(piece.cutout?.url ?? "", SHADOW_WIDTH)}")` }} aria-hidden="true" data-shadow />
    </>
  ) : railed ? (
    <>
      {soft ? (
        // eslint-disable-next-line @next/next/no-img-element -- 2 KB decoration in the garment's own box
        <img className={styles.soft} src={soft} alt="" aria-hidden="true" data-shadow />
      ) : piece.cutout ? (
        // no shadow file: a 48 px copy of the cut-out, whose own upscaling is the blur
        <span className={styles.softMade} style={{ maskImage: `url("${sized(piece.cutout.url, SHADOW_WIDTH)}")` }} aria-hidden="true" data-shadow />
      ) : null}
      <span className={styles.bar} aria-hidden="true" data-bar />
    </>
  ) : piece.cutout ? (
    <span className={styles.shadow} style={{ maskImage: `url("${sized(piece.cutout.url, 600)}")` }} aria-hidden="true" data-shadow />
  ) : null;

  const classes = [styles.station, mirror ? styles.mirror : "", fullScreen ? styles.full : "", inWalk ? styles.inWalk : ""];
  return (
    <section
      id={id}
      className={classes.filter(Boolean).join(" ")}
      style={vars}
      aria-label={piece.name}
      data-station={spec.id}
      data-light={lightLabel(spec)}
    >
      <figure className={`${styles.garment} ${railed ? styles.railed : ""} ${standing ? styles.standing : ""} ${floating ? styles.floating : ""}`} data-garment data-standing={standing ? "" : undefined} data-floating={floating ? "" : undefined}>
        {shadow}
        {onPiecePage ? (
          picture
        ) : (
          <Link href={`/piece/${piece.slug}`} className={styles.garmentLink}>
            <span className="visually-hidden">Details: </span>
            {picture}
          </Link>
        )}
      </figure>
      {railed ? <HangEngine closer={onPiecePage} back={back} name={piece.name} className={styles.tools} /> : null}
      <Dock piece={piece} world={world} host={host} indexLabel={indexLabel} linkName={!onPiecePage} />
    </section>
  );
}
