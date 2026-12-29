"use client";

/**
 * A pin on the shopper's door (ADR 0036). The pin stays in the middle and the
 * map moves under it, by finger, mouse, keys or "Use my location". It is a help
 * for the rider, never needed to order.
 *
 * Drawn here rather than with a map library: it is one pin and a few pictures.
 * Only the tiles in sight are asked for, and only once an area is chosen, so
 * the map's owner never hears of a shopper who is just looking.
 */

import { useEffect, useRef, useState } from "react";
import { inNepal, kmBetween, MAX_ZOOM, MIN_ZOOM, moved, tilesFor } from "@/lib/slippy.js";
import styles from "./PinMap.module.css";

/** @typedef {import("@/lib/slippy.js").LatLng} LatLng */

const STEP = 60; // px an arrow key moves the map
const DOOR_ZOOM = 17;
/** A pin further than this from the middle of the chosen district is somewhere else. */
const FAR_KM = 100;
/** A phone less sure than this has not found the door. */
const ROUGH_M = 150;

/**
 * @param {{ start: LatLng, startZoom: number, district: { name: string, at: LatLng | null }, pin: LatLng | null, onPin: (pin: LatLng | null) => void,
 *           tiles: string, credit: { text: string, href: string }, error?: string }} props
 */
export function PinMap({ start, startZoom, district, pin, onPin, tiles, credit, error }) {
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoomed, setZoom] = useState(/** @type {number | null} */ (null));
  const [dragging, setDragging] = useState(/** @type {LatLng | null} */ (null));
  const [says, setSays] = useState("");
  const [finding, setFinding] = useState(false);
  const [broken, setBroken] = useState(false);
  /** Fingers on the map. @type {React.RefObject<Map<number, { x: number, y: number }>>} */
  const fingers = useRef(new Map());
  const pinch = useRef(0);

  const at = dragging ?? pin ?? start;
  const zoom = zoomed ?? startZoom;
  const zoomBy = (/** @type {number} */ n) => setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom + n)));
  const drop = (/** @type {LatLng} */ [lat, lng]) => onPin([Number(lat.toFixed(6)), Number(lng.toFixed(6))]);
  const far = pin && district.at && kmBetween(pin, district.at) > FAR_KM;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  /** @param {React.PointerEvent} e */
  function onDown(e) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 2) pinch.current = spread();
  }

  /** @param {React.PointerEvent} e */
  function onMove(e) {
    const was = fingers.current.get(e.pointerId);
    if (!was) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 1) return setDragging((d) => moved(d ?? at, zoom, e.clientX - was.x, e.clientY - was.y));
    if (fingers.current.size !== 2) return;
    const ratio = spread() / (pinch.current || 1);
    if (ratio < 1.5 && ratio > 0.67) return;
    zoomBy(ratio > 1 ? 1 : -1);
    pinch.current = spread();
  }

  /** @param {React.PointerEvent} e */
  function onUp(e) {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size || !dragging) return;
    drop(dragging);
    setDragging(null);
    setSays("");
  }

  /** @param {React.KeyboardEvent} e */
  function onKey(e) {
    const step = /** @type {Record<string, [number, number]>} */ ({ ArrowUp: [0, STEP], ArrowDown: [0, -STEP], ArrowLeft: [STEP, 0], ArrowRight: [-STEP, 0] })[e.key];
    if (step) {
      e.preventDefault();
      drop(moved(at, zoom, ...step));
    } else if (e.key === "+" || e.key === "=") zoomBy(1);
    else if (e.key === "-") zoomBy(-1);
  }

  function locate() {
    if (!navigator.geolocation) return setSays("This browser can’t share a location. Move the map to your door instead.");
    setFinding(true);
    setSays("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setFinding(false);
        const here = /** @type {LatLng} */ ([coords.latitude, coords.longitude]);
        if (!inNepal(here)) return setSays("You seem to be outside Nepal. Move the map to where it should go.");
        drop(here);
        const rough = coords.accuracy > ROUGH_M;
        setZoom(rough ? DOOR_ZOOM - 2 : DOOR_ZOOM);
        setSays(rough ? `Your device is only sure to about ${Math.round(coords.accuracy / 50) * 50} m. Move the map until the pin is on your door.` : "");
      },
      (e) => {
        setFinding(false);
        setSays(e.code === e.PERMISSION_DENIED ? "Your browser didn’t share your location. Move the map to your door instead." : "Your location could not be found. Move the map to your door instead.");
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 }, // asked again means look again
    );
  }

  return (
    <div className={styles.pin} role="group" aria-labelledby="co-pin-title">
      <div className={styles.head}>
        <p id="co-pin-title">
          <b>Pin your door on the map</b> <span className={styles.small}>(optional)</span>
        </p>
        <button type="button" className={styles.here} onClick={locate} disabled={finding}>
          {finding ? "Finding you…" : "Use my location"}
        </button>
      </div>
      <div className={styles.frame}>
        <div
          ref={box} className={styles.map} data-drag={dragging ? "" : undefined} data-pinned={pin ? "" : undefined}
          tabIndex={0} role="application" aria-label="Map. The arrow keys move it under the pin, plus and minus zoom." aria-describedby="co-pin-says"
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey} onDoubleClick={() => zoomBy(1)}
        >
          {size.width
            ? tilesFor(at, zoom, size.width, size.height).map((t) => (
                // eslint-disable-next-line @next/next/no-img-element -- a map tile, already its own size
                <img
                  key={t.key} alt="" width={256} height={256} draggable={false} decoding="async" style={{ transform: `translate(${t.left}px, ${t.top}px)` }}
                  src={tiles.replace("{z}", String(t.z)).replace("{x}", String(t.x)).replace("{y}", String(t.y))}
                  onError={(e) => {
                    e.currentTarget.style.visibility = "hidden";
                    setBroken(true);
                  }}
                />
              ))
            : null}
          <svg className={styles.mark} viewBox="0 0 32 42" width="32" height="42" aria-hidden="true">
            <path d="M16 41C16 41 30 25 30 15A14 14 0 1 0 2 15C2 25 16 41 16 41Z" />
            <circle cx="16" cy="15" r="5" />
          </svg>
        </div>
        <div className={styles.zoom}>
          <button type="button" onClick={() => zoomBy(1)} disabled={zoom >= MAX_ZOOM} aria-label="Closer">
            +
          </button>
          <button type="button" onClick={() => zoomBy(-1)} disabled={zoom <= MIN_ZOOM} aria-label="Further away">
            −
          </button>
        </div>
        <a className={styles.credit} href={credit.href} target="_blank" rel="noopener">
          {credit.text}
        </a>
      </div>
      <p id="co-pin-says" className={error || far ? styles.trouble : styles.small} role="status">
        {error ||
          (far
            ? `This pin is a long way from ${district.name}. Is it where the parcel should go?`
            : says || (broken && !pin ? "The map isn’t loading. Your landmark is enough." : pin ? "Pinned. The rider gets this exact spot." : "Move the map until the pin is on your door."))}
        {pin ? (
          <button
            type="button" className={styles.link}
            onClick={() => {
              onPin(null);
              setZoom(null);
              setSays("");
            }}
          >
            Take the pin away
          </button>
        ) : null}
      </p>
    </div>
  );
}
