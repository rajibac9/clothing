/**
 * One plate layer. With an approved still (`plate.src`) it is a <picture>;
 * until then a placeholder SVG drawn from the manifest's shapes in token
 * colours, in master coordinates, stretched so the crop fills the frame.
 * Decorative: aria-hidden. Never placed over a garment (law 4).
 */

import { cropVars, exportWindow, MASTER, rectInCrop, windowRect } from "./crop.js";
import styles from "../walk.module.css";

/** @typedef {import("@/worlds/stories/b-shutter/plates.js").Shape} Shape */

/**
 * Fill for a token tone, mixed into --ground.
 * @param {Shape["tone"]} tone
 * @param {number | undefined} mix
 * @returns {string}
 */
export function toneFill(tone, mix) {
  return mix === undefined || mix >= 100 ? `var(--${tone})` : `color-mix(in srgb, var(--${tone}) ${mix}%, var(--ground))`;
}

/**
 * @param {{ shape: Shape, pattern: string }} props
 */
function ShapeEl({ shape, pattern }) {
  const fill = toneFill(shape.tone, shape.mix);
  if (shape.t === "ribs") {
    return (
      <g>
        <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} style={{ fill }} />
        <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} fill={`url(#${pattern}-${shape.gap})`} />
      </g>
    );
  }
  return <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} style={{ fill }} />;
}

/** @typedef {"high" | "soon" | "lazy"} PlateLoad BIBLE §7: LCP plates, right after LCP, on approach. */

const pc = (/** @type {number} */ n) => `${Math.round(n * 1000) / 1000}%`;

/**
 * clip-path inset for a master rect seen through a crop.
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @param {import("@/worlds/stories/b-shutter/plates.js").Crop} crop
 */
function insetIn(rect, crop) {
  const r = rectInCrop(rect, crop);
  return `${pc(r.top)} ${pc(100 - r.left - r.width)} ${pc(100 - r.top - r.height)} ${pc(r.left)}`;
}

/**
 * A real plate (ADR 0016): AVIF with WebP fallback per breakpoint, sized to
 * its export window. Garments never pass through here (law 4).
 * @param {{ src: import("@/worlds/stories/plate-manifest.js").PlateSrc, load: PlateLoad, className?: string, style?: Record<string, string> }} props
 */
function PlatePicture({ src, load, className, style }) {
  return (
    <picture className={className} style={style}>
      <source media="(min-width: 64rem)" type="image/avif" srcSet={src.desktop.avif} width={src.desktop.w} height={src.desktop.h} />
      <source media="(min-width: 64rem)" type="image/webp" srcSet={src.desktop.webp} width={src.desktop.w} height={src.desktop.h} />
      <source type="image/avif" srcSet={src.phone.avif} />
      <img
        src={src.phone.webp}
        width={src.phone.w}
        height={src.phone.h}
        alt=""
        decoding="async"
        loading={load === "lazy" ? "lazy" : "eager"}
        fetchPriority={load === "high" ? "high" : load === "soon" ? "low" : "auto"}
      />
    </picture>
  );
}

/**
 * The two halves of a clip for the fold threshold (BIBLE §10): split at the
 * centre seam.
 * @param {{ x: number, y: number, w: number, h: number }} clip
 */
export function foldHalves(clip) {
  const w = clip.w / 2;
  return [
    { side: /** @type {const} */ ("L"), rect: { ...clip, w } },
    { side: /** @type {const} */ ("R"), rect: { ...clip, x: clip.x + w, w } },
  ];
}

/**
 * @param {{ plate: import("@/worlds/stories/b-shutter/plates.js").Plate,
 *           crops: import("@/worlds/stories/b-shutter/plates.js").Crops,
 *           uid: string, push?: number, load?: PlateLoad, fold?: boolean }} props
 *   push: % of viewport height the plate travels down during the block's rise.
 *   load: how early a real plate's image loads (placeholders are inline).
 *   fold: a clipped plate opens as two leaves folding aside from the centre
 *     seam instead of rolling up (the same file, the same --rise).
 */
export function Plate({ plate, crops, uid, push, load = "lazy", fold = false }) {
  const motion = plate.clip && fold ? "fold" : plate.motion;
  /** @type {Record<string, string>} */
  const style = { ...cropVars(MASTER, crops) };
  if (push !== undefined) style["--push"] = `${push}svh`;

  if (plate.src) {
    // the export window, not the master, fills the box (P6 runs 1.5 frames tall)
    const box = cropVars(windowRect(exportWindow(plate, crops.phone)), crops, windowRect(exportWindow(plate, crops.desktop)));
    if (push !== undefined) box["--push"] = `${push}svh`;
    const src = plate.src;
    if (plate.clip && fold) {
      // the fold: each leaf clipped to its half of the opening, moved outward by its share of the half's width
      return (
        <div className={styles.plate} data-plate={plate.id} data-motion={motion} data-real="" style={box} aria-hidden="true">
          {foldHalves(plate.clip).map(({ side, rect }) => {
            const vars = {
              "--ci-p": insetIn(rect, crops.phone),
              "--ci-d": insetIn(rect, crops.desktop),
              "--clip-w-p": pc(rectInCrop(rect, crops.phone).width),
              "--clip-w-d": pc(rectInCrop(rect, crops.desktop).width),
            };
            return (
              <div key={side} className={styles.plateClip} style={/** @type {React.CSSProperties} */ (vars)}>
                <PlatePicture src={src} load={load} className={`${styles.mover} ${styles[`fold${side}`]} ${styles.fill}`} />
              </div>
            );
          })}
        </div>
      );
    }
    if (plate.clip) {
      // the shutter: clipped to the opening, raised by its share of the opening's height
      const clipVars = {
        "--ci-p": insetIn(plate.clip, crops.phone),
        "--ci-d": insetIn(plate.clip, crops.desktop),
        "--clip-h-p": pc(rectInCrop(plate.clip, crops.phone).height),
        "--clip-h-d": pc(rectInCrop(plate.clip, crops.desktop).height),
      };
      return (
        <div className={styles.plate} data-plate={plate.id} data-motion={motion} data-real="" style={box} aria-hidden="true">
          <div className={styles.plateClip} style={/** @type {React.CSSProperties} */ (clipVars)}>
            <PlatePicture src={plate.src} load={load} className={`${styles.mover} ${styles.fill}`} />
          </div>
        </div>
      );
    }
    return (
      <div className={styles.plate} data-plate={plate.id} data-motion={motion} data-real="" style={box} aria-hidden="true">
        <PlatePicture src={plate.src} load={load} className={styles.fill} />
      </div>
    );
  }

  const pattern = `${uid}-rib`;
  const gaps = [...new Set(plate.shapes.flatMap((s) => (s.t === "ribs" ? [s.gap] : [])))];
  const clipId = `${uid}-clip`;
  const body = plate.shapes.map((shape, i) => <ShapeEl key={i} shape={shape} pattern={pattern} />);

  return (
    <svg
      className={styles.plate}
      data-plate={plate.id}
      data-motion={motion}
      data-placeholder=""
      style={style}
      viewBox="0 0 1000 1000"
      preserveAspectRatio="none"
      overflow="visible"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {gaps.map((gap) => (
          <pattern key={gap} id={`${pattern}-${gap}`} width="1000" height={gap} patternUnits="userSpaceOnUse">
            <rect width="1000" height={Math.max(1, gap * 0.28)} className={styles.rib} />
          </pattern>
        ))}
        {plate.clip && fold
          ? foldHalves(plate.clip).map(({ side, rect }) => (
              <clipPath key={side} id={`${clipId}-${side}`}>
                <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} />
              </clipPath>
            ))
          : null}
        {plate.clip && !fold ? (
          <clipPath id={clipId}>
            <rect x={plate.clip.x} y={plate.clip.y} width={plate.clip.w} height={plate.clip.h} />
          </clipPath>
        ) : null}
      </defs>
      {plate.clip && fold ? (
        foldHalves(plate.clip).map(({ side, rect }) => (
          <g key={side} clipPath={`url(#${clipId}-${side})`}>
            <g className={`${styles.mover} ${styles[`fold${side}`]}`} style={/** @type {React.CSSProperties} */ ({ "--clip-w": `${rect.w}px` })}>
              {body}
            </g>
          </g>
        ))
      ) : plate.clip ? (
        <g clipPath={`url(#${clipId})`}>
          <g className={styles.mover} style={/** @type {React.CSSProperties} */ ({ "--clip-h": `${plate.clip.h}px` })}>
            {body}
          </g>
        </g>
      ) : (
        body
      )}
    </svg>
  );
}
