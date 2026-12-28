/**
 * One hanging garment as a body (ADR 0026): its hanger is moved by the rail, a
 * hand or the air, and the cloth follows down its length, each part later than
 * the one above. Plain numbers in, one pose out; the rail (RackEngine) and the
 * piece page (HangEngine) share it, cloth.js and the CSS draw it.
 */

import {
  CLOTH_SPRING, FLARE_SPRING, HEM_SPRING, PITCH_SPRING, spring, TAIL_SPRING, trail, TWIST_SPRING, wring,
} from "./path.js";

/** @typedef {{ sway: number, hem: number, tail: number, twist: number, pitch: number, flare: number }} Swing angles in degrees */

const node = () => ({ x: 0, v: 0 });

export function createHang() {
  const sway = node();
  const hem = node();
  const tail = node();
  const twist = node();
  const pitch = node();
  const flare = node();
  const all = [sway, hem, tail, twist, pitch, flare];
  return {
    /**
     * Move on by dt seconds.
     * @param {number} dt
     * @param {{ speed?: number, air?: number, turning?: number }} by
     *   speed = the hook's, sideways (stage widths/s); air = wind (degrees); turning = the hanger's (degrees/s)
     * @returns {boolean} at rest
     */
    step(dt, { speed = 0, air = 0, turning = 0 }) {
      spring(sway, trail(speed), CLOTH_SPRING.k, CLOTH_SPRING.c, dt);
      spring(hem, sway.x * 1.6, HEM_SPRING.k, HEM_SPRING.c, dt);
      spring(tail, hem.x * 1.35, TAIL_SPRING.k, TAIL_SPRING.c, dt);
      spring(twist, wring(turning), TWIST_SPRING.k, TWIST_SPRING.c, dt);
      spring(pitch, air, PITCH_SPRING.k, PITCH_SPRING.c, dt);
      spring(flare, pitch.x * 1.5, FLARE_SPRING.k, FLARE_SPRING.c, dt);
      // a twentieth of a degree is less than a pixel at the hem: stop there, and stop drawing
      const still = all.every((q) => Math.abs(q.x) < 0.05 && Math.abs(q.v) < 0.4);
      if (still) for (const q of all) q.x = q.v = 0;
      return still;
    },
    /** A push, in degrees per second: a hand brushing past, a size taken off the rail. @param {{ sway?: number, pitch?: number, twist?: number }} by */
    push({ sway: s = 0, pitch: p = 0, twist: t = 0 }) {
      sway.v = Math.max(-60, Math.min(60, sway.v + s));
      pitch.v = Math.max(-90, Math.min(90, pitch.v + p));
      twist.v = Math.max(-120, Math.min(120, twist.v + t));
    },
    still() {
      for (const q of all) q.x = q.v = 0;
    },
    /** @returns {Swing} */
    get swing() {
      return { sway: sway.x, hem: hem.x, tail: tail.x, twist: twist.x, pitch: pitch.x, flare: flare.x };
    },
  };
}
