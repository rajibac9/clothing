/**
 * The Rack in 3D (ADR 0024, 0026): the store's own garment photos hung as cloth,
 * in the room of ../room.js.
 *
 * Each photo sits on a mesh that is round like a garment, not flat like a card:
 * shoulders follow the hanger, the hem arrives late, twists, and swings towards
 * you. Garments cast a soft shadow on the wall and on the ones behind them, and
 * it slides out as they swing away from the wall. The photo's own pixels are
 * never lit, tinted or filtered (law 4). The bar is a steel tube that runs
 * through every hook, in front of its tip and behind its shank.
 *
 * It draws the same hooks, scales and angles as the CSS it replaces (Rail.module.css,
 * Station.module.css), so handing over from the server's picture, and back, doesn't
 * jump.
 */

import { openStage } from "../room.js";

const VERT = `#version 300 es
in vec2 a;
uniform vec2 uView, uHook, uSize, uCast;
uniform float uS, uTurn, uSway, uHem, uTail, uTwist, uPitch, uFlare, uGrow, uRound, uLift, uDeep;
out vec2 uv;
void main() {
  uv = (a - 0.5) * (1.0 + uGrow) + 0.5;
  float x = (uv.x - 0.5) * 2.0;
  float k = clamp((uv.y - 0.2) / 0.8, 0.0, 1.15);
  float cloth = smoothstep(0.12, 0.3, uv.y);
  float late = uHem - uSway;
  vec3 p = vec3((uv - vec2(0.5, 0.06)) * uSize, 0.0);
  p.z = uSize.x * uRound * (uDeep - x * x) * cloth; // uDeep: front and back meet at the side seams
  p.z += uSize.x * 0.004 * (abs(late) + abs(uTwist) * 6.0) * sin(x * 8.0 + k * 3.0) * k * k;
  p.x += (tan(late) * 0.5 + tan(uTail - uHem) * 0.32 * k * k) * uSize.y * k * k;
  // turned right round, the hook stays on the bar and the hanger swivels under it
  float turn = uTurn * (uDeep > 0.0 ? step(0.14, uv.y) : 1.0) + uTwist * k * k;
  float c = cos(turn), s = sin(turn);
  p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
  c = cos(uSway); s = sin(uSway);
  p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  float out_ = sin(uPitch) * p.y + sin(uFlare - uPitch) * uSize.y * 0.45 * k * k;
  p.z += out_ * (1.0 - uLift);
  p.y *= cos(uPitch);
  float w = 1.0 - p.z / 1500.0;
  vec2 at = uHook + uCast + uS * (p.xy / w + uLift * out_ * vec2(0.3, 0.22));
  vec2 ndc = vec2(at.x / uView.x * 2.0 - 1.0, 1.0 - at.y / uView.y * 2.0);
  gl_Position = vec4(ndc * w, 0.0, w);
}`;

const CLOTH = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D uMap;
uniform float uAlpha, uBack;
out vec4 o;
void main() {
  if (uBack > 0.0 && gl_FrontFacing) discard; // never the inside of the cloth
  vec4 c = texture(uMap, uv, -0.6);
  if (c.a < 0.02) discard;
  o = c * uAlpha;
  // the tip of the hook passes behind the bar, the shank in front
  gl_FragDepth = uv.y < 0.075 && uv.x < 0.496 ? 0.8 : 0.2;
}`;

const SHADOW = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D uMap;
uniform float uAlpha, uLod, uReach;
uniform vec3 uInk;
out vec4 o;
float cover(vec2 p) {
  vec2 q = clamp(p, vec2(0.0), vec2(1.0));
  vec2 d = (p - q) / uReach;
  return textureLod(uMap, q, uLod).a * exp(-dot(d, d) * 3.0);
}
void main() {
  float r = uReach, a = cover(uv) * 0.2;
  for (int i = 0; i < 8; i++) {
    float t = float(i) * 0.7854;
    a += cover(uv + vec2(cos(t), sin(t) * 0.8) * r) * 0.1;
  }
  a *= uAlpha * smoothstep(0.02, 0.2, uv.y);
  gl_FragDepth = 1.0;
  o = vec4(uInk * a, a);
}`;

/**
 * @typedef {import("./hang.js").Swing & { s: number, turn: number, part: number, alpha: number, photo?: number, deep?: number, seam?: number, far?: boolean }} Pose
 *   angles in degrees, in rail space. A garment with a back is two poses: photo = which picture (its own by default);
 *   deep = 0…1, how far it has opened up between them; seam = where its sides are, 0 = the middle … 1 = the photo's edge; far = the side facing away, which casts nothing
 */

/**
 * Where things are on the stage, in CSS pixels, as the CSS has them.
 * @typedef {{ w: number, h: number, xa: number, ya: number, gw: number, gh: number, rod: number, taper: number,
 *             run: number, slope: number, dir: number, before: number, far: number, shop: [number, number, number, number] }} Layout
 *   xa, ya = the front hook; gw × gh = the photo; rod = the bar's half width; run = px to the vanishing point (0 = the
 *   bar crosses straight over); slope = degrees; before, far = how far the bar runs each way; shop = the text to keep clear
 */

/**
 * Where you stand. All optional: nothing moves the picture at rest.
 * @typedef {{ tilt?: number, step?: number, drift?: number, day?: number, zoom?: number, fx?: number, fy?: number }} View
 *   tilt = degrees on the slope; step = share of the run; drift = the light's slide (−1…1); day = 0…1 as the light
 *   comes on; zoom about the point fx, fy (px)
 */

/** @type {import("../room.js").Painter<Layout, Pose, View>} */
const CLOTHES = {
  shaders: { cloth: [VERT, CLOTH], shadow: [VERT, SHADOW] },
  paint({ gl, own, maps, ink, zoom, lens, grid, wall, bar, at, w, h }, poses, { tilt = 0, step = 0, drift = 0, day = 1 }) {
    const { dir, gw, gh } = at;
    const run = at.run * (1 + step);
    const fall = Math.tan(((at.slope + (at.run ? tilt : 0)) * Math.PI) / 180);
    /** @param {number} s @param {number} part */
    const hook = (s, part) => {
      const away = (1 - s) * run;
      return lens(at.xa + dir * (away + (part * w) / 100), at.ya + away * fall);
    };
    const rod = {
      from: /** @type {[number, number]} */ ([at.xa - dir * at.before, at.ya - at.before * fall]),
      to: /** @type {[number, number]} */ ([at.xa + dir * at.far, at.ya + at.far * fall]),
      wide: /** @type {[number, number]} */ ([at.rod * 1.25, at.rod * at.taper]),
    };

    // painter's order: the light, the bar's shadow, then each garment's shadow and cloth from the back
    gl.depthFunc(gl.ALWAYS);
    wall({ x: at.xa + gw * (0.3 + drift * 0.12), y: at.ya + gh * (0.42 - drift * 0.16), unit: gh, dark: 0.17 * day });
    bar({ ...rod, soft: 4, cast: [gh * 0.03, gh * 0.045] });
    const order = poses.map((_, i) => i).filter((i) => poses[i].alpha > 0.01 && maps[poses[i].photo ?? i]?.tex).sort((a, b) => poses[a].s - poses[b].s);
    for (const i of order) {
      const q = poses[i];
      const [hx, hy] = hook(q.s, q.part);
      const map = maps[q.photo ?? i];
      gl.bindTexture(gl.TEXTURE_2D, map.tex);
      const lod = Math.log2(map.w / 1200);
      for (const pass of /** @type {const} */ (["ambient", "contact", "cloth"])) {
        if (q.far && pass !== "cloth") continue;
        const { p, at: u } = pass === "cloth" ? own.cloth : own.shadow;
        gl.useProgram(p);
        gl.uniform2f(u.uView, w, h);
        gl.uniform2f(u.uHook, hx, hy);
        gl.uniform2f(u.uSize, gw, gh);
        gl.uniform1f(u.uS, q.s * zoom);
        gl.uniform1f(u.uTurn, (dir * q.turn * Math.PI) / 180);
        gl.uniform1f(u.uSway, (dir * q.sway * Math.PI) / 180);
        gl.uniform1f(u.uHem, (dir * q.hem * Math.PI) / 180);
        gl.uniform1f(u.uTail, (dir * q.tail * Math.PI) / 180);
        gl.uniform1f(u.uTwist, (dir * q.twist * Math.PI) / 180);
        gl.uniform1f(u.uPitch, (q.pitch * Math.PI) / 180);
        gl.uniform1f(u.uFlare, (q.flare * Math.PI) / 180);
        gl.uniform1f(u.uLift, pass === "cloth" ? 0 : 1);
        gl.uniform1f(u.uDeep, (q.deep ?? 0) * (q.seam ?? 1) ** 2);
        if (pass === "cloth") {
          gl.uniform2f(u.uCast, 0, 0);
          gl.uniform1f(u.uGrow, 0);
          gl.uniform1f(u.uRound, 0.085 * (1 + (q.deep ?? 0))); // a body has more depth than its front alone shows
          gl.uniform1f(u.uAlpha, q.alpha);
          gl.uniform1f(u.uBack, q.deep ? 1 : 0);
          gl.depthMask(true);
        } else {
          const wide = pass === "ambient";
          const d = gh * q.s * zoom * (wide ? 0.042 : 0.012); // light from the left: shadows fall right
          gl.uniform2f(u.uCast, d, d * 0.85);
          gl.uniform1f(u.uRound, 0); // a shadow is flat, or it would fold over itself
          gl.uniform1f(u.uGrow, wide ? 0.36 : 0.12);
          gl.uniform1f(u.uAlpha, q.alpha * (wide ? 0.2 : 0.26));
          gl.uniform1f(u.uLod, lod + (wide ? 5.6 : 4));
          gl.uniform1f(u.uReach, wide ? 0.055 : 0.016);
          gl.uniform3fv(u.uInk, ink);
          gl.depthMask(false);
        }
        grid();
      }
    }
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    bar(rod);
  },
};

/**
 * Hang one rail in 3D; null when this device shouldn't (the CSS rail stays).
 * @param {HTMLElement} root the section the canvas is laid over
 * @param {HTMLImageElement[]} photos one per garment, in rail order
 * @param {() => Layout} layout asked again whenever the size changes
 * @param {() => void} redraw asked for after a resize or when a sharper photo has arrived
 */
export const hangCloth = (root, photos, layout, redraw) => openStage(root, photos, layout, redraw, CLOTHES);
