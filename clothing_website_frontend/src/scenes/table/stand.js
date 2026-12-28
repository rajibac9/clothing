/**
 * The turning table in 3D (ADR 0030), in the room of ../room.js: a round stone
 * top in a steel hoop, hung on three wires, with the store's own photos of shoes,
 * bags and hats standing on it.
 *
 * Each photo is a little round (its middle stands nearer than its edges), so
 * it turns like a thing and not like a card. Light comes through the same window
 * as on the wall: it lies across the stone, and things throw their shadow over it
 * to the right. The photo's own pixels are never lit, tinted or filtered (law 4).
 *
 * It uses the numbers of ring.js, as the CSS does (Table.module.css), so the
 * server's picture and this one are the same picture.
 */

import { openStage, WINDOW } from "../room.js";
import { DISC, EDGE, FLOOR, HOOP, PERSPECTIVE, WIRES } from "./ring.js";

const THING_V = `#version 300 es
in vec2 a;
uniform vec2 uView, uAt, uSize, uCast;
uniform vec3 uLens;
uniform float uS, uTurn, uDeep, uGrow, uRise;
out vec2 uv;
void main() {
  uv = (a - 0.5) * (1.0 + uGrow) + 0.5;
  vec3 p = vec3((uv - vec2(0.5, 1.0)) * uSize, 0.0);
  float across = (uv.x - 0.5) * 2.0, up = (uv.y - 0.62) * 1.7;
  p.z = uDeep * uSize.x * (1.0 - across * across) * max(0.0, 1.0 - up * up); // round, like a body, and never rippled
  float c = cos(uTurn), s = sin(uTurn);
  p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
  p.y += p.z * uRise; // seen from higher up, what is nearer is lower
  vec2 at = uAt + uS * (p.xy / (1.0 - p.z / 1500.0)) + uCast;
  at = uLens.xy + (at - uLens.xy) * uLens.z;
  gl_Position = vec4(at.x / uView.x * 2.0 - 1.0, 1.0 - at.y / uView.y * 2.0, 0.0, 1.0);
}`;

const THING = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D uMap;
out vec4 o;
void main() { o = texture(uMap, uv, -0.6); }`;

const COVER = `
float cover(sampler2D map, vec2 p, float reach, float lod) {
  vec2 q = clamp(p, vec2(0.0), vec2(1.0));
  vec2 d = (p - q) / reach;
  return textureLod(map, q, lod).a * exp(-dot(d, d) * 3.0);
}
float soft(sampler2D map, vec2 p, float reach, float lod) {
  float a = cover(map, p, reach, lod) * 0.2;
  for (int i = 0; i < 8; i++) {
    float t = float(i) * 0.7854;
    a += cover(map, p + vec2(cos(t), sin(t)) * reach, reach, lod) * 0.1;
  }
  return a;
}`;

/* where it touches: the same shape, a hair lower and to the right, dark only near the stone */
const TOUCH = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D uMap;
uniform float uAlpha, uLod, uReach;
uniform vec3 uInk;
out vec4 o;
${COVER}
void main() {
  float a = soft(uMap, uv, uReach, uLod) * uAlpha * smoothstep(0.35, 0.95, uv.y);
  o = vec4(uInk * a, a);
}`;

/* its shadow lying on the stone: the shape laid over to the right and away from you, softer with its height */
const LAID_V = `#version 300 es
in vec2 a;
uniform vec2 uView, uSeat, uSize;
uniform vec3 uLens;
uniform vec4 uTable; // cx, horizon, camera height, D
uniform float uTurn, uUp, uSlant;
out vec2 uv, plane;
void main() {
  uv = (a - 0.5) * 1.7 + 0.5;
  float x = (uv.x - 0.5) * uSize.x, y = (1.0 - uv.y) * uSize.y + uUp;
  plane = uSeat + vec2(x * cos(uTurn) + y * uSlant, x * sin(uTurn) + y * 0.36);
  float w = 1.0 + plane.y / uTable.w;
  vec2 at = vec2(uTable.x + plane.x / w, uTable.y + uTable.z / w);
  at = uLens.xy + (at - uLens.xy) * uLens.z;
  gl_Position = vec4((at.x / uView.x * 2.0 - 1.0) * w, (1.0 - at.y / uView.y * 2.0) * w, 0.0, w);
}`;

const LAID = `#version 300 es
precision highp float;
in vec2 uv, plane;
uniform sampler2D uMap;
uniform float uAlpha, uLod, uR;
uniform vec3 uInk;
out vec4 o;
${COVER}
void main() {
  float up = clamp(1.0 - uv.y, 0.0, 1.0);
  float a = soft(uMap, uv, 0.02 + 0.07 * up, uLod + 1.4 * up) * uAlpha * (1.0 - 0.75 * up);
  a *= 1.0 - smoothstep(0.975, 0.99, length(plane - vec2(0.0, uR)) / (uR * ${EDGE.toFixed(4)})); // it ends with the table
  o = vec4(uInk * a, a);
}`;

const FLAT_V = `#version 300 es
in vec2 a;
uniform vec2 uView;
out vec2 q;
void main() {
  q = vec2(a.x, 1.0 - a.y) * uView;
  gl_Position = vec4(a * 2.0 - 1.0, 0.0, 1.0);
}`;

/* the table itself, worked out per pixel, so its edge is smooth at any size */
const TOP = `#version 300 es
precision highp float;
in vec2 q;
uniform vec3 uLens, uInk, uGround;
uniform vec4 uTable, uShop; // cx, horizon, camera height, D
uniform float uR, uRot, uSeats, uDark, uSlant, uLamp;
out vec4 o;
${WINDOW}
const float TAU = 6.2831853;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
/* a point of the picture on a level plane, h below the table top: x and depth from the middle, in table radii */
vec2 on(vec2 p, float h) {
  float s = max((p.y - uTable.y) / (uTable.z + h), 0.02);
  return vec2((p.x - uTable.x) / s, uTable.w * (1.0 / s - 1.0) - uR) / (uR * ${EDGE.toFixed(4)});
}
float mark(float turns, float width) { float d = abs(fract(turns + 0.5) - 0.5); float f = fwidth(turns); return f > 0.45 ? 0.0 : 1.0 - smoothstep(width, width + f * 1.2, d); }
void main() {
  vec2 p = uLens.xy + (q - uLens.xy) / uLens.z;
  float thick = uR * ${HOOP.toFixed(4)};
  vec2 t = on(p, 0.0), b = on(p, thick), m = on(p, thick * 0.5);
  float r = length(t), rb = min(length(b), length(m));
  float e = fwidth(r) * 0.75, eb = fwidth(length(b)) * 0.75;
  float top = 1.0 - smoothstep(1.0 - e, 1.0 + e, r);
  float body = max(top, 1.0 - smoothstep(1.0 - eb, 1.0 + eb, rb));

  // its shadow on the wall, below it and to the right
  vec2 c = vec2(uTable.x, uTable.y + uTable.z);
  vec2 d = (p - c - vec2(uR * 0.16, uTable.z * 0.34)) / vec2(uR * 0.98, uTable.z * 0.62);
  vec2 off = max(max(uShop.xy - q, q - uShop.zw), 0.0);
  float a = 0.17 * uDark * (1.0 - smoothstep(0.1, 1.25, length(d))) * smoothstep(0.0, uR * 0.16, length(off));

  // the stone: the window's light lies across it, and stays where it is while the table turns under it
  float across = t.x * 0.62 - t.y * (0.25 + uSlant * 0.6) + 0.06;
  float light = mix((pane(across, -0.46, -0.04, 0.05) + pane(across, 0.04, 0.46, 0.05)) * pane(t.y * 0.55 + t.x * 0.1, -0.6, 0.6, 0.12), exp(-dot(t, t) * 0.7), uLamp);
  float ang = atan(t.x, -t.y) - uRot;
  vec2 grain = floor(vec2(cos(ang), sin(ang)) * r * 210.0);
  float dark = 0.045 + 0.085 * (1.0 - light) * uDark + 0.05 * step(0.93, hash(grain)) * (1.0 - smoothstep(0.3, 1.0, fwidth(r) * 210.0));
  vec3 col = mix(uGround, uInk, dark);

  // the hoop's rim: steel, with a mark for every place and four between, like a rule
  float rim = smoothstep(0.956 - e, 0.956 + e, r);
  float a0 = atan(t.x, -t.y);
  float shine = 0.1 + 0.42 * exp(-pow((a0 + 0.95) / 0.42, 2.0)) + 0.18 * exp(-pow((a0 - 1.9) / 0.5, 2.0));
  float turns = ang / TAU * uSeats;
  float marks = max(mark(turns, 0.009), 0.5 * mark(turns * 5.0, 0.02) * step(0.974, r));
  col = mix(col, mix(uInk, uGround, clamp(shine + marks * 0.75, 0.0, 0.92)), rim);

  // the hoop's side, round: bright where it faces the window
  float side = length(b) < 1.0 ? b.x : m.x;
  float steel = 0.05 + 0.5 * exp(-pow((side + 0.46) / 0.13, 2.0)) + 0.12 * exp(-pow((side + 0.2) / 0.3, 2.0)) + 0.14 * exp(-pow((side - 0.8) / 0.08, 2.0));
  col = mix(mix(uInk, uGround, steel), col, top);

  col += (hash(q) - 0.5) / 255.0; // no banding
  o = vec4(mix(uInk * a, col, body), max(a, body));
}`;

/**
 * One thing on the table. `s`, `sx`, `turn` as ring.js has them; `lift` = 0…1,
 * how far it is picked up; `photo` = which picture, its own by default.
 * @typedef {{ s: number, sx: number, turn: number, lift?: number, photo?: number }} Pose
 */

/**
 * Where the table is, in CSS pixels, as the CSS has it.
 * @typedef {{ w: number, h: number, cx: number, fy: number, r: number, cam: number, gw: number, seats: number,
 *             shop: [number, number, number, number] }} Layout
 *   cx, fy = where the thing in front touches the table; r = the ring of seats; cam = how high above it you stand;
 *   gw = the square picture of the thing in front; shop = the text to keep clear
 */

/**
 * @typedef {{ rot?: number, rise?: number, drift?: number, day?: number, zoom?: number, fx?: number, fy?: number }} View
 *   rot = seats turned; rise = the camera's height, as a share more or less; drift = the light's slide (−1…1);
 *   day = 0…1 as the light comes on; zoom about the point fx, fy (px)
 */

/** @type {import("../room.js").Painter<Layout, Pose, View>} */
const TABLE = {
  shaders: { thing: [THING_V, THING], touch: [THING_V, TOUCH], laid: [LAID_V, LAID], top: [FLAT_V, TOP] },
  paint({ gl, own, maps, ink, ground, zoom, grid, wall, bar, sky, at, w, h }, poses, { rot = 0, rise = 0, drift = 0, day = 1, fx = 0, fy = 0 }) {
    const { cx, r, gw } = at;
    const D = r / PERSPECTIVE;
    const cam = at.cam * (1 + rise);
    const eye = at.fy - cam; // the horizon
    const table = /** @type {const} */ ([cx, eye, cam, D]);
    const slant = 0.42 + sky.slant * 0.35;

    gl.disable(gl.DEPTH_TEST);
    wall({ x: cx + r * (0.34 + drift * 0.12), y: at.fy - cam * (0.35 + drift * 0.3), unit: r * 1.45, dark: 0.17 * day });

    /** A wire, from its place on the hoop up out of the picture. @param {typeof WIRES[number]} at_ */
    const wire = ({ x, s }) => {
      if (at.w < r * 1.7) return; // on a phone the hoop runs off both sides, and its wires with it
      const X = cx + x * r;
      const Y = eye + cam * s;
      bar({ from: [X, Y - r * 0.012 * s], to: [X + 0.01, -10], wide: [Math.max(0.8, r * 0.0034 * s), Math.max(0.7, r * 0.003 * s)] });
    };
    wire(WIRES[2]); // the one at the back passes behind the table

    {
      const { p, at: u } = own.top;
      gl.useProgram(p);
      gl.uniform2f(u.uView, w, h);
      gl.uniform3f(u.uLens, fx, fy, zoom);
      gl.uniform4fv(u.uTable, table);
      gl.uniform4fv(u.uShop, at.shop);
      gl.uniform3fv(u.uInk, ink);
      gl.uniform3fv(u.uGround, ground);
      gl.uniform1f(u.uR, r);
      gl.uniform1f(u.uRot, (-rot / at.seats) * Math.PI * 2);
      gl.uniform1f(u.uSeats, at.seats);
      gl.uniform1f(u.uDark, day);
      gl.uniform1f(u.uSlant, sky.slant);
      gl.uniform1f(u.uLamp, sky.lamp);
      grid();
    }

    const order = poses.map((_, i) => i).filter((i) => maps[poses[i].photo ?? i]?.tex).sort((a, b) => poses[a].s - poses[b].s);
    /** Its picture inside the square frame, standing on the frame's floor. @param {number} i */
    const sizeOf = (i) => {
      const m = maps[poses[i].photo ?? i];
      const shape = m.w / m.h;
      return { m, tw: shape < 1 ? gw * shape : gw, th: shape < 1 ? gw : gw / shape, sink: gw * (1 - FLOOR) };
    };

    // every shadow lies on the stone before anything stands on it
    for (const i of order) {
      const q = poses[i];
      const { m, tw, th, sink } = sizeOf(i);
      const { p, at: u } = own.laid;
      const lift = q.lift ?? 0;
      gl.bindTexture(gl.TEXTURE_2D, m.tex);
      gl.useProgram(p);
      gl.uniform2f(u.uView, w, h);
      gl.uniform3f(u.uLens, fx, fy, zoom);
      gl.uniform4fv(u.uTable, table);
      gl.uniform2f(u.uSeat, (q.sx / q.s) * r, D * (1 / q.s - 1));
      gl.uniform2f(u.uSize, tw, th);
      gl.uniform1f(u.uUp, lift * gw * 0.12 - sink);
      gl.uniform1f(u.uSlant, slant);
      gl.uniform1f(u.uTurn, (q.turn * 0.3 * Math.PI) / 180); // never along its own shadow, which would fold to a line
      gl.uniform1f(u.uR, r);
      gl.uniform1f(u.uAlpha, 0.3 * day * (1 - lift * 0.35));
      gl.uniform1f(u.uLod, Math.log2(m.w / 1200) + 4.4 + lift);
      gl.uniform3fv(u.uInk, ink);
      grid();
    }

    const things = own.thing;
    let hung = false;
    for (const i of order) {
      const q = poses[i];
      if (!hung && q.s > WIRES[0].s) {
        hung = true;
        wire(WIRES[0]);
        wire(WIRES[1]);
      }
      const { m, tw, th, sink } = sizeOf(i);
      const lift = q.lift ?? 0;
      const x = cx + q.sx * r;
      const y = eye + cam * q.s + sink * q.s;
      gl.bindTexture(gl.TEXTURE_2D, m.tex);
      for (const { p, at: u } of [own.touch, things]) {
        const touch = p === own.touch.p;
        gl.useProgram(p);
        gl.uniform2f(u.uView, w, h);
        gl.uniform3f(u.uLens, fx, fy, zoom);
        gl.uniform2f(u.uAt, x, touch ? y : y - lift * gw * 0.12 * q.s);
        gl.uniform2f(u.uSize, tw, th);
        gl.uniform1f(u.uS, q.s);
        gl.uniform1f(u.uTurn, (q.turn * Math.PI) / 180);
        gl.uniform1f(u.uRise, touch ? 0 : rise * 0.7);
        gl.uniform1f(u.uDeep, touch ? 0 : 0.13);
        gl.uniform1f(u.uGrow, touch ? 0.12 : 0);
        gl.uniform2f(u.uCast, touch ? gw * q.s * 0.012 : 0, touch ? gw * q.s * 0.014 : 0);
        if (touch) {
          gl.uniform1f(u.uAlpha, 0.72 * (1 - lift));
          gl.uniform1f(u.uLod, Math.log2(m.w / 1200) + 3.6);
          gl.uniform1f(u.uReach, 0.014);
          gl.uniform3fv(u.uInk, ink);
        }
        grid();
      }
    }
    if (!hung) {
      wire(WIRES[0]);
      wire(WIRES[1]);
    }
    gl.enable(gl.DEPTH_TEST);
  },
};

/**
 * The table as the page has it, read from its CSS picture (the disc is the probe).
 * @param {HTMLElement} root the section @param {HTMLElement} disc @param {HTMLElement} front the thing in front
 * @param {Element | null | undefined} text the shop's words @param {number} seats
 * @returns {Layout}
 */
export function tableLayout(root, disc, front, text, seats) {
  const box = root.getBoundingClientRect();
  const d = disc.getBoundingClientRect();
  const t = text?.getBoundingClientRect() ?? box;
  const cam = d.height / (DISC.front + DISC.back);
  return {
    w: root.clientWidth, h: root.clientHeight, seats,
    cx: d.left - box.left + d.width / 2, fy: d.top - box.top + cam * DISC.back, r: d.width / 2 / DISC.a, cam,
    gw: front.offsetWidth,
    // beside the table the shop's words start at the ceiling; under it, where they start
    shop: [t.left - box.left, t.width < box.width * 0.6 ? 0 : t.top - box.top, t.right - box.left, t.bottom - box.top],
  };
}

/**
 * Set things on the table in 3D; null when this device shouldn't (the CSS table stays).
 * @param {HTMLElement} root @param {HTMLImageElement[]} photos one per thing @param {() => Layout} layout
 * @param {() => void} redraw
 */
export const setTable = (root, photos, layout, redraw) => openStage(root, photos, layout, redraw, TABLE);
