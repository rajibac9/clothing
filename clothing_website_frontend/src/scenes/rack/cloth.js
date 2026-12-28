/**
 * The Rack in 3D (ADR 0024, 0026): the store's own garment photos hung as cloth.
 * WebGL2 without a library, because this is two small shaders on one grid;
 * three.js would cost 120 KB to draw the same picture.
 *
 * Each photo sits on a mesh that is round like a garment, not flat like a card:
 * shoulders follow the hanger, the hem arrives late, twists, and swings towards
 * you. Garments cast a soft shadow on the wall and on the ones behind them, and
 * it slides out as they swing away from the wall. Behind them daylight falls
 * through a window onto the wall (a lamp at night). The photo's own pixels are
 * never lit, tinted or filtered (law 4). The bar is a steel tube that runs
 * through every hook, in front of its tip and behind its shank.
 *
 * It draws the same hooks, scales and angles as the CSS it replaces (Rail.module.css,
 * Station.module.css), so handing over from the server's picture, and back, doesn't
 * jump. One GL context serves every rail on the page: each one in view owns a
 * plain canvas and gets its frame copied in.
 */

const COLS = 26;
const ROWS = 30;
const MAX_DPR = 2;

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

const WALL_V = `#version 300 es
in vec2 a;
uniform vec2 uView;
out vec2 q;
void main() {
  q = vec2(a.x, 1.0 - a.y) * uView;
  gl_Position = vec4(a * 2.0 - 1.0, 0.0, 1.0);
}`;

/* Daylight by leaving it out: the wall is a little darker where the window's bars stop the light.
   Nothing at the top and bottom edges, so two rails share one wall, and nothing behind the shop's text. */
const WALL_F = `#version 300 es
precision highp float;
in vec2 q;
uniform vec2 uView, uAt;
uniform vec4 uShop;
uniform vec3 uInk;
uniform float uUnit, uSlant, uDark, uLamp;
out vec4 o;
float pane(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }
void main() {
  vec2 p = (q - uAt) / uUnit;
  float s = 0.014 + 0.03 * smoothstep(-0.6, 0.7, p.y);
  float x = p.x - p.y * uSlant, y = p.y - p.x * 0.16;
  float window = (pane(x, -0.46, -0.03, s) + pane(x, 0.03, 0.46, s)) * (pane(y, -0.62, -0.2, s) + pane(y, -0.14, 0.28, s) + pane(y, 0.34, 0.76, s));
  float light = mix(window, exp(-dot(p, p) * 1.1), uLamp);
  float edge = smoothstep(0.0, 0.3, q.y / uView.y) * smoothstep(0.0, 0.3, 1.0 - q.y / uView.y);
  vec2 off = max(max(uShop.xy - q, q - uShop.zw), 0.0);
  float a = uDark * (1.0 - light) * edge * smoothstep(0.0, 0.3, length(off) / uUnit);
  a += (fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0 * step(0.002, a); // no banding
  gl_FragDepth = 1.0;
  o = vec4(uInk * a, a);
}`;

const BAR_V = `#version 300 es
in vec2 a;
uniform vec2 uView, uFrom, uTo, uWide, uCast;
uniform float uSoft;
out vec2 q;
void main() {
  float v = (a.y * 2.0 - 1.0) * uSoft;
  vec2 along = uTo - uFrom, n = normalize(vec2(-along.y, along.x)) * sign(along.x);
  vec2 at = mix(uFrom, uTo, a.x) + n * v * mix(uWide.x, uWide.y, a.x) + uCast;
  q = vec2(a.x, v);
  gl_Position = vec4(at.x / uView.x * 2.0 - 1.0, 1.0 - at.y / uView.y * 2.0, 0.0, 1.0);
}`;

const BAR_F = `#version 300 es
precision highp float;
in vec2 q;
uniform vec3 uInk, uGround;
uniform float uSoft;
out vec4 o;
void main() {
  if (uSoft > 1.5) { // its shadow
    float a = 0.2 * exp(-q.y * q.y * 0.7) * smoothstep(1.0, 0.85, q.x);
    gl_FragDepth = 1.0;
    o = vec4(uInk * a, a);
    return;
  }
  float g = q.y;
  float shine = 0.05 + 0.16 * smoothstep(0.6, -0.9, g) + 0.62 * exp(-pow((g + 0.42) / 0.17, 2.0)) + 0.13 * exp(-pow((g - 0.74) / 0.12, 2.0));
  float a = 1.0 - smoothstep(1.0 - fwidth(g) * 1.2, 1.0, abs(g));
  gl_FragDepth = 0.5;
  o = vec4(mix(uInk, uGround, shine) * a, a);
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

/** The light by Kathmandu's sky (html[data-sky], set by the clock before first paint): how low the sun is, and the lamp. */
const SKY = /** @type {Record<string, { slant: number, lamp: number }>} */ ({
  predawn: { slant: 0.75, lamp: 1 },
  day: { slant: 0.42, lamp: 0 },
  evening: { slant: 0.85, lamp: 0 },
  night: { slant: 0, lamp: 1 },
});

/** @param {WebGL2RenderingContext} gl @param {string} v @param {string} f */
function program(gl, v, f) {
  const p = gl.createProgram();
  for (const [type, src] of /** @type {const} */ ([[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]])) {
    const s = /** @type {WebGLShader} */ (gl.createShader(type));
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, "a");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`rack shader: ${gl.getProgramInfoLog(p)}`);
  /** @type {Record<string, WebGLUniformLocation | null>} */
  const at = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const name = /** @type {WebGLActiveInfo} */ (gl.getActiveUniform(p, i)).name;
    at[name] = gl.getUniformLocation(p, name);
  }
  return { p, at };
}

/** The page's one GL context. @type {ReturnType<typeof boot> | null} */
let shared = null;

function boot() {
  const canvas = document.createElement("canvas");
  // a software renderer would be slower than the CSS rail it replaces
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const grid = new Float32Array((COLS + 1) * (ROWS + 1) * 2);
  const index = new Uint16Array(COLS * ROWS * 6);
  for (let y = 0, i = 0; y <= ROWS; y++) for (let x = 0; x <= COLS; x++) grid.set([x / COLS, y / ROWS], 2 * i++);
  for (let y = 0, i = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++, i += 6) {
      const q = y * (COLS + 1) + x;
      index.set([q, q + 1, q + COLS + 1, q + 1, q + COLS + 2, q + COLS + 1], i);
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, grid, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.DEPTH_TEST);
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  return {
    canvas, gl, count: index.length, aniso, lost: false,
    cloth: program(gl, VERT, CLOTH), shadow: program(gl, VERT, SHADOW), bar: program(gl, BAR_V, BAR_F), wall: program(gl, WALL_V, WALL_F),
  };
}

/** A CSS colour as 0–1 sRGB. @param {string} css @param {CanvasRenderingContext2D} ctx */
function rgb(css, ctx) {
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  ctx.clearRect(0, 0, 1, 1);
  return [d[0] / 255, d[1] / 255, d[2] / 255];
}

/** Photos go to the GPU one a frame, whichever rail they are for: together they would be felt. @type {Promise<void>} */
let line = Promise.resolve();
const myTurn = () => (line = line.then(() => new Promise((go) => requestAnimationFrame(() => go()))));

/**
 * What an <img> asks for. Without it the image resizer answers a script with a JPEG, which has no transparency: every
 * uploaded garment would hang in a black box. The same words also find the <img>'s own copy in the browser's cache.
 */
const ACCEPT = "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8";

/**
 * A photo ready for the GPU. From its file, a browser unpacks it off the main
 * thread; from the <img> it would freeze the page for up to 100 ms, just as its
 * rail scrolls in. The file is already here: this asks the browser's cache.
 * @param {HTMLImageElement} img @param {string} src
 */
async function unpack(img, src) {
  const how = /** @type {const} */ ({ premultiplyAlpha: "premultiply", colorSpaceConversion: "none" });
  try {
    const file = await fetch(src, { cache: "force-cache", headers: { Accept: ACCEPT } });
    if (file.ok) return await createImageBitmap(await file.blob(), how);
  } catch {
    // no matter: the <img> has it
  }
  return createImageBitmap(img, how);
}

/**
 * Hang one rail in 3D. Resolves once every garment's photo is on the GPU, so
 * nothing pops in; null when this device shouldn't (the CSS rail stays).
 * @param {HTMLElement} root the section the canvas is laid over
 * @param {HTMLImageElement[]} photos one per garment, in rail order
 * @param {() => Layout} layout asked again whenever the size changes
 * @param {() => void} redraw asked for after a resize or when a sharper photo has arrived
 * @returns {Promise<{ draw: (poses: Pose[], view?: View) => void, add: (photo: HTMLImageElement) => Promise<number>, settled: () => void, stop: () => void } | null>}
 *   add = one more photo, not in the page (a garment's back); resolves to its place in `photos`
 */
export async function hangCloth(root, photos, layout, redraw) {
  photos = [...photos];
  try {
    shared ??= boot();
  } catch {
    return null; // a driver that can't build the shaders keeps the CSS rail
  }
  const g = shared;
  if (!g || g.lost) return null;
  const { gl } = g;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.stage = "";
  const ctx = canvas.getContext("2d", { willReadFrequently: false });
  if (!ctx) return null;
  const css = getComputedStyle(root);
  const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const ink = rgb(css.getPropertyValue("--c-ink"), /** @type {CanvasRenderingContext2D} */ (probe));
  const ground = rgb(css.getPropertyValue("--c-ground"), /** @type {CanvasRenderingContext2D} */ (probe));

  const maps = photos.map(() => ({ tex: /** @type {WebGLTexture | null} */ (null), src: "", w: 1 }));
  let live = true;
  /** Photos whose larger file has arrived but isn't hung yet. @type {Set<number>} */
  const sharper = new Set();

  /** @param {number} i */
  async function load(i) {
    const img = photos[i];
    if (!img.complete || !img.naturalWidth) await new Promise((ok, no) => {
      img.addEventListener("load", ok, { once: true });
      img.addEventListener("error", no, { once: true });
      img.loading = "eager";
    });
    const src = img.currentSrc;
    if (src === maps[i].src) return;
    const bitmap = await unpack(img, src);
    await myTurn();
    if (!live || !g || g.lost) return bitmap.close();
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (g.aniso) gl.texParameterf(gl.TEXTURE_2D, g.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.deleteTexture(maps[i].tex);
    maps[i] = { tex, src, w: bitmap.width };
    bitmap.close();
  }

  /** @type {Layout} */
  let at = layout();
  const sky = SKY[document.documentElement.dataset.sky ?? "day"] ?? SKY.day;
  function measure() {
    at = layout();
    const dpr = Math.min(MAX_DPR, devicePixelRatio || 1);
    canvas.width = Math.round(at.w * dpr);
    canvas.height = Math.round(at.h * dpr);
  }

  /** @param {Pose[]} poses @param {View} [view] */
  function draw(poses, { tilt = 0, step = 0, drift = 0, day = 1, zoom = 1, fx = 0, fy = 0 } = {}) {
    if (!g || g.lost || !live) return;
    const { w, h, dir, gw, gh } = at;
    const W = canvas.width;
    const H = canvas.height;
    if (!W || !H) return;
    if (g.canvas.width < W || g.canvas.height < H) {
      g.canvas.width = Math.max(g.canvas.width, W);
      g.canvas.height = Math.max(g.canvas.height, H);
    }
    gl.viewport(0, g.canvas.height - H, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const run = at.run * (1 + step);
    const fall = Math.tan(((at.slope + (at.run ? tilt : 0)) * Math.PI) / 180);
    /** Through the lens. @param {number} x @param {number} y @returns {[number, number]} */
    const lens = (x, y) => [fx + (x - fx) * zoom, fy + (y - fy) * zoom];
    /** @param {number} s @param {number} part */
    const hook = (s, part) => {
      const away = (1 - s) * run;
      return lens(at.xa + dir * (away + (part * w) / 100), at.ya + away * fall);
    };
    /** @param {number} soft @param {number} cx @param {number} cy */
    const bar = (soft, cx, cy) => {
      const { p, at: u } = g.bar;
      gl.useProgram(p);
      gl.uniform2f(u.uView, w, h);
      gl.uniform2f(u.uFrom, ...lens(at.xa - dir * at.before, at.ya - at.before * fall));
      gl.uniform2f(u.uTo, ...lens(at.xa + dir * at.far, at.ya + at.far * fall));
      gl.uniform2f(u.uWide, at.rod * 1.25 * zoom, at.rod * at.taper * zoom);
      gl.uniform2f(u.uCast, cx * zoom, cy * zoom);
      gl.uniform1f(u.uSoft, soft);
      gl.uniform3fv(u.uInk, ink);
      gl.uniform3fv(u.uGround, ground);
      gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0);
    };
    const wall = () => {
      const { p, at: u } = g.wall;
      gl.useProgram(p);
      gl.uniform2f(u.uView, w, h);
      gl.uniform2f(u.uAt, ...lens(at.xa + gw * (0.3 + drift * 0.12), at.ya + gh * (0.42 - drift * 0.16)));
      gl.uniform4f(u.uShop, ...at.shop);
      gl.uniform3fv(u.uInk, ink);
      gl.uniform1f(u.uUnit, gh * zoom);
      gl.uniform1f(u.uSlant, sky.slant);
      gl.uniform1f(u.uLamp, sky.lamp);
      gl.uniform1f(u.uDark, 0.17 * day);
      gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0);
    };

    // painter's order: the light, the bar's shadow, then each garment's shadow and cloth from the back
    gl.depthFunc(gl.ALWAYS);
    wall();
    bar(4, gh * 0.03, gh * 0.045);
    const order = poses.map((_, i) => i).filter((i) => poses[i].alpha > 0.01 && maps[poses[i].photo ?? i]?.tex).sort((a, b) => poses[a].s - poses[b].s);
    for (const i of order) {
      const q = poses[i];
      const [hx, hy] = hook(q.s, q.part);
      const map = maps[q.photo ?? i];
      gl.bindTexture(gl.TEXTURE_2D, map.tex);
      const lod = Math.log2(map.w / 1200);
      for (const pass of /** @type {const} */ (["ambient", "contact", "cloth"])) {
        if (q.far && pass !== "cloth") continue;
        const { p, at: u } = pass === "cloth" ? g.cloth : g.shadow;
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
        gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0);
      }
    }
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    bar(1, 0, 0);

    ctx?.clearRect(0, 0, W, H);
    ctx?.drawImage(g.canvas, 0, 0, W, H, 0, 0, W, H);
  }

  const onLost = (/** @type {Event} */ e) => {
    e.preventDefault();
    g.lost = true; // the server's rail is still there: show it
    stop();
    redraw(); // whoever draws it finds out
  };
  const sized = new ResizeObserver(() => {
    measure();
    redraw();
  });
  const onPhoto = (/** @type {Event} */ e) => {
    const i = photos.indexOf(/** @type {HTMLImageElement} */ (e.target));
    if (i < 0) return;
    sharper.add(i);
    redraw(); // the loop runs, comes to rest, and calls settled()
  };
  /** The rail is still: now a sharper photo can go to the GPU without a stutter. */
  function settled() {
    const [i] = sharper;
    if (i === undefined) return;
    sharper.delete(i);
    load(i).then(redraw, () => {});
  }

  /** @param {HTMLImageElement} photo */
  async function add(photo) {
    const i = photos.push(photo) - 1;
    maps.push({ tex: null, src: "", w: 1 });
    await load(i);
    return i;
  }

  function stop() {
    if (!live) return;
    live = false;
    sized.disconnect();
    root.removeEventListener("load", onPhoto, true);
    g?.canvas.removeEventListener("webglcontextlost", onLost);
    root.toggleAttribute("data-cloth", false);
    canvas.remove();
    for (const m of maps) gl.deleteTexture(m.tex);
  }

  try {
    await Promise.all(photos.map((_, i) => load(i)));
  } catch {
    stop();
    return null;
  }
  if (!live) return null;
  g.canvas.addEventListener("webglcontextlost", onLost);
  root.addEventListener("load", onPhoto, true); // a sharper file from srcset
  measure();
  root.append(canvas);
  sized.observe(root);
  return { draw, add, settled, stop };
}
