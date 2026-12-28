/**
 * The 3D room every stage of the shop is drawn in (ADR 0024, 0026, 0030): the
 * page's one WebGL2 context, the store's photos on the GPU, the wall with its
 * window light, and the steel. The rail (rack/cloth.js) and the turning table
 * (table/stand.js) each bring a painter; everything they share lives here.
 *
 * WebGL2 without a library, because the shop needs a few small shaders on one
 * grid; three.js would cost 120 KB to draw the same picture. The photos' own
 * pixels are never lit, tinted or filtered (law 4). One GL context serves every
 * stage on the page: each one in view owns a plain canvas and gets its frame
 * copied in.
 */

const COLS = 26;
const ROWS = 30;
const MAX_DPR = 2;

const WALL_V = `#version 300 es
in vec2 a;
uniform vec2 uView;
out vec2 q;
void main() {
  q = vec2(a.x, 1.0 - a.y) * uView;
  gl_Position = vec4(a * 2.0 - 1.0, 0.0, 1.0);
}`;

/** The window's light at a point, 0 where its bars stop it: `p` in window units, `s` how soft. */
export const WINDOW = `
float pane(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1.0 - smoothstep(b - s, b + s, x)); }
float window(float x, float y, float s) {
  return (pane(x, -0.46, -0.03, s) + pane(x, 0.03, 0.46, s)) * (pane(y, -0.62, -0.2, s) + pane(y, -0.14, 0.28, s) + pane(y, 0.34, 0.76, s));
}`;

/* Daylight by leaving it out: the wall is a little darker where the window's bars stop the light.
   Nothing at the top and bottom edges, so two stages share one wall, and nothing behind the shop's text. */
const WALL_F = `#version 300 es
precision highp float;
in vec2 q;
uniform vec2 uView, uAt;
uniform vec4 uShop;
uniform vec3 uInk;
uniform float uUnit, uSlant, uDark, uLamp;
out vec4 o;
${WINDOW}
void main() {
  vec2 p = (q - uAt) / uUnit;
  float s = 0.014 + 0.03 * smoothstep(-0.6, 0.7, p.y);
  float light = mix(window(p.x - p.y * uSlant, p.y - p.x * 0.16, s), exp(-dot(p, p) * 1.1), uLamp);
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

/** The light by Kathmandu's sky (html[data-sky], set by the clock before first paint): how low the sun is, and the lamp. */
const SKY = /** @type {Record<string, { slant: number, lamp: number }>} */ ({
  predawn: { slant: 0.75, lamp: 1 },
  day: { slant: 0.42, lamp: 0 },
  evening: { slant: 0.85, lamp: 0 },
  night: { slant: 0, lamp: 1 },
});

/** @typedef {{ p: WebGLProgram, at: Record<string, WebGLUniformLocation | null> }} Program */

/** @param {WebGL2RenderingContext} gl @param {string} v @param {string} f @returns {Program} */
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
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`shader: ${gl.getProgramInfoLog(p)}`);
  /** @type {Program["at"]} */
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
  // a software renderer would be slower than the CSS stage it replaces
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
  /** Each painter's own programs, made once. @type {Map<unknown, Record<string, Program>>} */
  const made = new Map();
  return {
    canvas, gl, made, count: index.length, lost: false, aniso: gl.getExtension("EXT_texture_filter_anisotropic"),
    bar: program(gl, BAR_V, BAR_F), wall: program(gl, WALL_V, WALL_F),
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

/** Photos go to the GPU one a frame, whichever stage they are for: together they would be felt. @type {Promise<void>} */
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
 * stage scrolls in. The file is already here: this asks the browser's cache.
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

/** One photo on the GPU: `w`, `h` in its own pixels. @typedef {{ tex: WebGLTexture | null, src: string, w: number, h: number }} Photo */

/**
 * What a painter is given for one frame. Lengths are CSS pixels of the stage;
 * `lens` puts a point through the zoom; `grid` draws the shared mesh with the
 * program in use.
 * @typedef {{
 *   gl: WebGL2RenderingContext, own: Record<string, Program>, maps: Photo[], ink: number[], ground: number[],
 *   zoom: number, lens: (x: number, y: number) => [number, number], grid: () => void,
 *   wall: (how: { x: number, y: number, unit: number, dark: number }) => void,
 *   bar: (how: { from: [number, number], to: [number, number], wide: [number, number], soft?: number, cast?: [number, number] }) => void,
 *   sky: { slant: number, lamp: number }, at: any, w: number, h: number,
 * }} Paint
 */

/**
 * @template L, P, V
 * @typedef {{ shaders: Record<string, readonly [string, string]>, paint: (g: Paint & { at: L }, poses: P[], view: V) => void }} Painter
 */

/**
 * Open a stage over a section. Resolves once every photo is on the GPU, so
 * nothing pops in; null when this device shouldn't (the CSS stage stays).
 * @template {{ w: number, h: number, shop: [number, number, number, number] }} L
 * @template P
 * @template {{ zoom?: number, fx?: number, fy?: number }} V
 * @param {HTMLElement} root the section the canvas is laid over
 * @param {HTMLImageElement[]} photos one per thing, in the page's order
 * @param {() => L} layout where things are, as the CSS has them; asked again whenever the size changes
 * @param {() => void} redraw asked for after a resize or when a sharper photo has arrived
 * @param {Painter<L, P, V>} painter
 * @returns {Promise<{ draw: (poses: P[], view?: V) => void, add: (photo: HTMLImageElement) => Promise<number>, settled: () => void, stop: () => void } | null>}
 *   add = one more photo, not in the page (a garment's back); resolves to its place in `photos`
 */
export async function openStage(root, photos, layout, redraw, painter) {
  photos = [...photos];
  try {
    shared ??= boot();
    if (shared && !shared.lost && !shared.made.has(painter)) {
      const { gl } = shared;
      shared.made.set(painter, Object.fromEntries(Object.entries(painter.shaders).map(([name, [v, f]]) => [name, program(gl, v, f)])));
    }
  } catch {
    return null; // a driver that can't build the shaders keeps the CSS stage
  }
  const g = shared;
  if (!g || g.lost) return null;
  const { gl } = g;
  const own = /** @type {Record<string, Program>} */ (g.made.get(painter));
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.stage = "";
  const ctx = canvas.getContext("2d", { willReadFrequently: false });
  if (!ctx) return null;
  const css = getComputedStyle(root);
  const probe = /** @type {CanvasRenderingContext2D} */ (document.createElement("canvas").getContext("2d", { willReadFrequently: true }));
  const ink = rgb(css.getPropertyValue("--c-ink"), probe);
  const ground = rgb(css.getPropertyValue("--c-ground"), probe);

  /** @type {Photo[]} */
  const maps = photos.map(() => ({ tex: null, src: "", w: 1, h: 1 }));
  let live = true;
  /** Photos whose larger file has arrived but isn't shown yet. @type {Set<number>} */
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
    maps[i] = { tex, src, w: bitmap.width, h: bitmap.height };
    bitmap.close();
  }

  /** @type {L} */
  let at = layout();
  const sky = SKY[document.documentElement.dataset.sky ?? "day"] ?? SKY.day;
  function measure() {
    at = layout();
    const dpr = Math.min(MAX_DPR, devicePixelRatio || 1);
    canvas.width = Math.round(at.w * dpr);
    canvas.height = Math.round(at.h * dpr);
  }

  const grid = () => gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0);

  /** @param {P[]} poses @param {V} [view] */
  function draw(poses, view = /** @type {V} */ ({})) {
    if (!g || g.lost || !live) return;
    const { w, h } = at;
    const { zoom = 1, fx = 0, fy = 0 } = view;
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
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    /** Through the lens. @param {number} x @param {number} y @returns {[number, number]} */
    const lens = (x, y) => [fx + (x - fx) * zoom, fy + (y - fy) * zoom];

    painter.paint({
      gl, own, maps, ink, ground, zoom, lens, grid, sky, at, w, h,
      wall({ x, y, unit, dark }) {
        const { p, at: u } = g.wall;
        gl.useProgram(p);
        gl.uniform2f(u.uView, w, h);
        gl.uniform2f(u.uAt, ...lens(x, y));
        gl.uniform4f(u.uShop, ...at.shop);
        gl.uniform3fv(u.uInk, ink);
        gl.uniform1f(u.uUnit, unit * zoom);
        gl.uniform1f(u.uSlant, sky.slant);
        gl.uniform1f(u.uLamp, sky.lamp);
        gl.uniform1f(u.uDark, dark);
        grid();
      },
      bar({ from, to, wide, soft = 1, cast = [0, 0] }) {
        const { p, at: u } = g.bar;
        gl.useProgram(p);
        gl.uniform2f(u.uView, w, h);
        gl.uniform2f(u.uFrom, ...lens(...from));
        gl.uniform2f(u.uTo, ...lens(...to));
        gl.uniform2f(u.uWide, wide[0] * zoom, wide[1] * zoom);
        gl.uniform2f(u.uCast, cast[0] * zoom, cast[1] * zoom);
        gl.uniform1f(u.uSoft, soft);
        gl.uniform3fv(u.uInk, ink);
        gl.uniform3fv(u.uGround, ground);
        grid();
      },
    }, poses, view);

    ctx?.clearRect(0, 0, W, H);
    ctx?.drawImage(g.canvas, 0, 0, W, H, 0, 0, W, H);
  }

  const onLost = (/** @type {Event} */ e) => {
    e.preventDefault();
    g.lost = true; // the server's picture is still there: show it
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
  /** The stage is still: now a sharper photo can go to the GPU without a stutter. */
  function settled() {
    const [i] = sharper;
    if (i === undefined) return;
    sharper.delete(i);
    load(i).then(redraw, () => {});
  }

  /** @param {HTMLImageElement} photo */
  async function add(photo) {
    const i = photos.push(photo) - 1;
    maps.push({ tex: null, src: "", w: 1, h: 1 });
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
