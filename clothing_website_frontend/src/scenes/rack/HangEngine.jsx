"use client";

/**
 * One garment on its own bar, alive (ADR 0026): the piece page and the
 * collection. The server drew it as an <img>; this island loads hang-one.js when
 * it comes near, which adds:
 *
 * - the same cloth as the rail it came from (cloth.js, loaded when it is near):
 *   it swings as you scroll past, as a pointer brushes it, and when its size
 *   goes into the bag;
 * - drag sideways to turn it on its hanger; let go and it swings back. If the
 *   store photographed its back, it turns right round, and Front | Back does
 *   the same with a click or a key (ADR 0028, 0029);
 * - on the piece page, "Look closer": a click, a tap or the button brings the
 *   fabric up to you; the pointer, a finger or the arrow keys move over it.
 *
 * Without WebGL the <img> itself is enlarged; with reduced motion nothing
 * swings, and closer and the back are instant. Without JS there are no buttons;
 * the back is a picture below instead (PieceDetails.jsx).
 */

import { useEffect, useRef, useState } from "react";
import { Sides } from "@/ui/Sides.jsx";

/**
 * @param {{ closer?: boolean, back?: { src: string, srcSet?: string, sizes?: string, alt: string } | null, name?: string, className?: string }} props
 *   closer = the piece page's "Look closer"; back = the garment from behind, if there is such a photo
 */
export function HangEngine({ closer = false, back = null, name = "", className }) {
  const anchor = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const [near, setNear] = useState(false);
  const [away, setAway] = useState(/** @type {boolean | null} */ (false)); // null = its photo never came
  const [ready, setReady] = useState(false);
  const sources = JSON.stringify(back); // a new object each render, the same photo

  useEffect(() => {
    const button = anchor.current;
    const section = button?.closest("[data-station]");
    if (!button || !section) return;
    let live = true;
    /** @type {(() => void) | undefined} */
    let stop;
    const watch = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        watch.disconnect();
        import("./hang-one.js").then(({ hangOne }) => {
          if (!live) return;
          stop = hangOne(button, { closer, back: JSON.parse(sources), said: setNear, turned: setAway });
          setReady(true);
        }, () => {}); // offline: the photo is still there
      },
      { rootMargin: "50% 0px" },
    );
    watch.observe(section);
    return () => {
      live = false;
      watch.disconnect();
      stop?.();
      setReady(false);
      setNear(false);
      setAway(false);
    };
  }, [closer, sources]);

  return (
    <div className={className} data-tools>
      {back && ready && away !== null ? <Sides name={name} away={away} /> : null}
      <button ref={anchor} type="button" aria-pressed={near} hidden={!ready || !closer} data-closer-button>
        {near ? "Step back" : "Look closer"}
        <span className="visually-hidden"> {near ? "from" : "at"} {name}. Arrow keys move over the fabric.</span>
      </button>
    </div>
  );
}
