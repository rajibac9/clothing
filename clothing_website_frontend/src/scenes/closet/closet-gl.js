/**
 * The closet, lit (ADR 0041): the same measurements as the page's CSS 3D
 * (plan.js), as real boards, carved lattice, one light from the left and the
 * shadows it throws. It stands on the page itself: wall and floor are only the
 * shadows that fall on them, so the shop's name on the wall behind stays text.
 *
 * The garments are the store's own photos. Their pixels go to the screen as
 * they are: never lit, tinted, tone-mapped or shadowed (law 4); they only throw
 * shadows. Loaded lazily, drawn only when something moved, freed by dispose().
 */

import {
  AmbientLight, BoxGeometry, CanvasTexture, Color, ConeGeometry, CustomBlending, CylinderGeometry, DirectionalLight, DoubleSide,
  Group, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping,
  NoColorSpace, Object3D, OneFactor, OneMinusSrcAlphaFactor, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, RepeatWrapping,
  Scene, ShaderMaterial, ShadowMaterial, SRGBColorSpace, Texture, TorusGeometry, WebGLRenderer,
} from "three";
import { DOOR, EYE, lattice, PHOTO, SHELL } from "./plan.js";

const RAD = Math.PI / 180;
/** The closet turns about this depth, its own middle. */
export const PIVOT = -0.3;

const CLOTH_V = `
uniform float uSway, uHem, uTwist, uRound;
varying vec2 vUv;
void main() {
  vUv = uv;
  float x = (uv.x - 0.5) * 2.0;
  float k = clamp((uv.y - 0.2) / 0.8, 0.0, 1.0); // 0 at the shoulders, 1 at the hem
  vec3 p = position;
  p.z += uRound * (0.4 - x * x) * smoothstep(0.1, 0.3, uv.y);
  p.x += tan(uHem - uSway) * ${PHOTO.h.toFixed(3)} * 0.5 * k * k;
  float t = uTwist * k * k;
  p = vec3(p.x * cos(t) + p.z * sin(t), p.y, p.z * cos(t) - p.x * sin(t));
  p.xy = vec2(p.x * cos(uSway) - p.y * sin(uSway), p.x * sin(uSway) + p.y * cos(uSway));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const CLOTH_F = `
uniform sampler2D uMap;
uniform float uAlpha;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uMap, vUv, -0.6);
  if (c.a < 0.02) discard;
  gl_FragColor = c * uAlpha;
}`;

/** What the <img> itself asks for, so the browser's own copy is found (../room.js). */
const ACCEPT = "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8";

/** @param {HTMLImageElement} img */
async function photoOf(img) {
  if (!img.complete || !img.naturalWidth) {
    img.loading = "eager";
    await img.decode();
  }
  const how = /** @type {const} */ ({ premultiplyAlpha: "premultiply", colorSpaceConversion: "none" });
  try {
    const file = await fetch(img.currentSrc, { cache: "force-cache", headers: { Accept: ACCEPT } });
    if (file.ok) return await createImageBitmap(await file.blob(), how);
  } catch {
    // no matter: the <img> has it
  }
  return createImageBitmap(img, how);
}

/** A colour of the shop: `share` of `b` in `a`. @param {string} a @param {string} [b] @param {number} [share] */
const mix = (a, b = a, share = 0) => new Color(a).lerp(new Color(b), share);

/** Painted wood: a fine long grain, light and dark, for the bump and the colour. */
function grain() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
  x.fillStyle = "#e6e6e6";
  x.fillRect(0, 0, 256, 512);
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // the same wood every time
  for (let i = 0; i < 900; i++) {
    const v = Math.round(195 + r() * 60);
    x.fillStyle = `rgb(${v} ${v} ${v} / ${0.1 + r() * 0.3})`;
    x.fillRect(r() * 256, r() * 512 - 90, 0.6 + r() * 1.7, 60 + r() * 220);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** The dark that gathers where something stands. */
function footprint() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
  const d = x.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const u = Math.max(0, Math.abs((i % 128) - 63.5) / 64 - 0.62) / 0.38;
    const v = Math.max(0, Math.abs(Math.floor(i / 128) - 63.5) / 64 - 0.45) / 0.55;
    d.data[i * 4 + 3] = 255 * Math.max(0, 1 - Math.hypot(u, v)) ** 2;
  }
  x.putImageData(d, 0, 0);
  return new CanvasTexture(c);
}

/**
 * @typedef {{ x: number, z: number, turn: number, alpha: number, sway?: number, hem?: number, twist?: number }} Hung metres and degrees
 * @typedef {{ w: number, h: number, m: number, x: number, y: number }} Stage CSS px: the canvas, a metre, and where the eye looks
 * @typedef {{ hung: Hung[], yaw: number, pitch: number, step: number, doors: number }} View
 *   step = metres nearer; doors = degrees open
 * @typedef {{ img: HTMLImageElement, x: number, y: number, z: number, w: number, turn: number }} Standing its photo's own floor at y
 */

/**
 * Build it. Resolves once every photo is on the GPU, so nothing pops in.
 * @param {HTMLCanvasElement} canvas
 * @param {{ clothes: HTMLImageElement[], standing: Standing[], tokens: { ground: string, ink: string, stone: string, earth: string }, lite: boolean }} what
 * @returns {Promise<{ size: (s: Stage) => void, draw: (v: View) => void, dispose: () => void }>}
 */
export async function buildCloset(canvas, { clothes, standing, tokens, lite }) {
  /** @type {{ dispose(): void }[]} */
  const trash = [];
  const keep = /** @template {{ dispose(): void }} T @param {T} x @returns {T} */ (x) => (trash.push(x), x);

  const bitmaps = await Promise.all([...clothes, ...standing.map((s) => s.img)].map(photoOf));

  const renderer = keep(new WebGLRenderer({ canvas, alpha: true, antialias: true, failIfMajorPerformanceCaveat: true, powerPreference: "high-performance" }));
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.setClearColor(0, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.5, 30);
  camera.position.set(0, EYE.y, EYE.away);
  // nearer, then turned about its own middle
  const room = new Group();
  const inner = new Group();
  room.position.set(0, EYE.y, PIVOT);
  inner.position.set(0, -EYE.y, -PIVOT);
  room.add(inner);
  scene.add(room);

  // -- wood ------------------------------------------------------------------
  const wood = keep(grain());
  const paint = (/** @type {Color} */ color, rough = 0.5) => keep(new MeshStandardMaterial({ color, map: wood, bumpMap: wood, bumpScale: 0.6, roughness: rough }));
  const green = paint(mix(tokens.stone, tokens.ground, 0.07), 0.44);
  const carved = paint(mix(tokens.stone, tokens.ground, 0.14), 0.4);
  const lining = keep(new MeshStandardMaterial({ color: tokens.ground, roughness: 0.9, bumpMap: wood, bumpScale: 0.35 }));
  const steel = keep(new MeshStandardMaterial({ color: mix(tokens.ink, tokens.ground, 0.22), roughness: 0.28, metalness: 0.1 }));
  const red = paint(new Color(tokens.earth), 0.5);

  const unit = keep(new BoxGeometry(1, 1, 1));
  /** A board: its size and its middle. @param {number[]} size @param {number[]} at @param {MeshStandardMaterial} [mat] @param {Object3D} [to] */
  function board(size, at, mat = green, to = inner) {
    const g = keep(unit.clone());
    // the grain runs along the longest side, the same size on every board
    const uv = g.attributes.uv;
    const [w, h] = [Math.max(size[0], size[2]), size[1]];
    for (let i = 0; i < uv.count; i++) w > h * 1.4 ? uv.setXY(i, uv.getY(i) * h * 1.6 + at[1], uv.getX(i) * w * 0.8) : uv.setXY(i, uv.getX(i) * w * 1.6 + at[0], uv.getY(i) * h * 0.8);
    const b = new Mesh(g, mat);
    b.scale.set(size[0], size[1], size[2]);
    b.position.set(at[0], at[1], at[2]);
    b.castShadow = b.receiveShadow = true;
    to.add(b);
    return b;
  }

  // -- the shell -------------------------------------------------------------
  const { w: W, h: H, d: D, board: T, plinth, crown } = SHELL;
  const mid = -D / 2;
  board([W, H - plinth, 0.02], [0, (H + plinth) / 2, -D + 0.01], lining);
  for (const s of [-1, 1]) {
    board([T, H - plinth, D], [s * (W / 2 - T / 2), (H + plinth) / 2, mid]);
    board([0.004, H - plinth - T, D - 0.05], [s * (W / 2 - T - 0.002), (H + plinth) / 2, mid - 0.01], lining).castShadow = false;
  }
  board([W, T, D], [0, H - T / 2, mid]);
  board([W - 2 * T, 0.004, D - 0.05], [0, H - T - 0.002, mid - 0.01], lining).castShadow = false;
  board([W, T, D], [0, plinth + T / 2, mid]);
  board([W - 2 * T, 0.004, D - 0.05], [0, plinth + T + 0.002, mid - 0.01], lining).castShadow = false;
  board([W - 0.06, plinth, D - 0.06], [0, plinth / 2, mid - 0.01]);
  board([W - 2 * T, 0.026, D - 0.12], [0, SHELL.shelf, mid - 0.05], lining);
  board([W - 2 * T, 0.03, 0.014], [0, SHELL.shelf, -0.105], red).castShadow = false; // the shelf's painted lip

  // the crown: a fillet, a row of teeth and diamonds, and the slab over them
  board([W + 0.05, 0.03, D + 0.03], [0, H + 0.015, mid + 0.015], carved);
  board([W + 0.02, crown - 0.06, D], [0, H + crown / 2, mid + 0.01]);
  board([W + 0.16, 0.04, D + 0.09], [0, H + crown - 0.01, mid + 0.045], carved);
  board([W + 0.1, 0.025, D + 0.06], [0, H + crown - 0.043, mid + 0.03]);
  const spin = new Object3D();
  /** The same small thing many times. @param {any} geo @param {MeshStandardMaterial} mat @param {{ at: number[], turn?: number[], size: number[] }[]} many @param {Object3D} to */
  function many(geo, mat, many, to) {
    const set = keep(new InstancedMesh(geo, mat, many.length));
    many.forEach(({ at, turn = [0, 0, 0], size }, i) => {
      spin.position.set(at[0], at[1], at[2]);
      spin.rotation.set(turn[0], turn[1], turn[2]);
      spin.scale.set(size[0], size[1], size[2]);
      spin.updateMatrix();
      set.setMatrixAt(i, spin.matrix);
    });
    set.castShadow = set.receiveShadow = true;
    to.add(set);
  }
  const teeth = 34;
  many(unit, carved, Array.from({ length: teeth }, (_, i) => ({ at: [((i + 0.5) / teeth - 0.5) * (W + 0.02), H + crown - 0.075, 0.03], size: [0.032, 0.036, 0.045] })), inner);
  const diamond = keep(new ConeGeometry(1, 1, 4, 1));
  many(diamond, red, Array.from({ length: 15 }, (_, i) => ({ at: [((i + 0.5) / 15 - 0.5) * W, H + 0.063, 0.024], turn: [Math.PI / 2, 0, 0], size: [0.03, 0.016, 0.03] })), inner);

  // the bar, and the short rail that pulls out for the one you hold
  const tube = keep(new CylinderGeometry(0.0125, 0.0125, 1, 20));
  const bar = new Mesh(tube, steel);
  bar.rotation.z = Math.PI / 2;
  bar.scale.y = W - 2 * T;
  bar.position.set(0, SHELL.rod, SHELL.rodAt);
  const pull = new Mesh(tube, steel);
  pull.rotation.x = Math.PI / 2;
  pull.scale.y = 0.98;
  pull.position.set(0, SHELL.rod + 0.028, SHELL.rodAt + 0.21);
  for (const b of [bar, pull]) {
    b.castShadow = b.receiveShadow = true;
    inner.add(b);
  }

  // -- the doors -------------------------------------------------------------
  const doors = [-1, 1].map((s) => {
    const hinge = new Group();
    hinge.position.set((s * W) / 2, plinth, 0.012);
    const leaf = new Group(); // its own middle at the door's, closed
    leaf.position.set((-s * DOOR.w) / 2, DOOR.h / 2, 0);
    hinge.add(leaf);
    const { w, h, frame: f, panel, strip } = DOOR;
    const dw = w - 0.006;
    for (const e of [-1, 1]) board([f, h, 0.036], [e * (dw / 2 - f / 2), 0, 0], green, leaf);
    board([dw - 2 * f, f, 0.036], [0, h / 2 - f / 2, 0], green, leaf);
    board([dw - 2 * f, f, 0.036], [0, -h / 2 + f / 2, 0], green, leaf);
    board([dw - 2 * f, f, 0.036], [0, -h / 2 + f * 1.5 + panel, 0], green, leaf);
    board([dw - 2 * f, panel, 0.014], [0, -h / 2 + f + panel / 2, 0], carved, leaf);
    many(diamond, carved, [-1, 1].flatMap((side) => [
      { at: [0, -h / 2 + f + panel / 2, side * 0.013], turn: [(side * Math.PI) / 2, 0, 0], size: [0.3, 0.026, 0.17] },
      { at: [0, -h / 2 + f + panel / 2, side * 0.026], turn: [(side * Math.PI) / 2, 0, 0], size: [0.12, 0.026, 0.07] },
    ]), leaf);
    const lw = dw - 2 * f;
    const lh = h - panel - 3 * f;
    const ly = -h / 2 + 2 * f + panel + lh / 2;
    const strips = lattice(lw, lh, DOOR.gap);
    many(unit, carved, strips.map((q) => ({ at: [q.x, ly + q.y, q.lean * 0.005], turn: [0, 0, q.lean * (Math.PI / 4)], size: [q.length, strip, 0.011] })), leaf);
    // a small stud wherever two strips cross
    const step = DOOR.gap * Math.SQRT2;
    const studs = [];
    for (let i = -20; i <= 20; i++) for (let j = -40; j <= 40; j++) {
      if ((i + j) % 2 === 0) continue;
      const x = (i * step) / 2;
      const y = (j * step) / 2;
      if (Math.abs(x) < lw / 2 - 0.012 && Math.abs(y) < lh / 2 - 0.012) studs.push({ at: [x, ly + y, 0], turn: [0, 0, Math.PI / 4], size: [0.027, 0.027, 0.026] });
    }
    many(unit, green, studs, leaf);
    // ring pulls, both sides
    const ring = keep(new TorusGeometry(0.034, 0.005, 10, 28));
    for (const side of [-1, 1]) {
      const r = new Mesh(ring, steel);
      r.position.set(-s * (dw / 2 - f / 2), -0.02, side * 0.027);
      r.castShadow = true;
      leaf.add(r);
      const plate = new Mesh(tube, steel);
      plate.scale.set(1.3, 0.012, 1.3);
      plate.rotation.x = Math.PI / 2;
      plate.position.set(-s * (dw / 2 - f / 2), 0.014, side * 0.022);
      leaf.add(plate);
    }
    inner.add(hinge);
    return { hinge, s };
  });

  // -- photos ----------------------------------------------------------------
  const maps = bitmaps.map((b) => {
    const t = keep(new Texture(b));
    t.flipY = false; // a bitmap is already the right way up; the geometry's uv runs down
    t.premultiplyAlpha = false; // done while unpacking
    t.colorSpace = NoColorSpace; // the photo's own numbers go straight through
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  });
  /** @param {Texture} map @param {number} round */
  const cloth = (map, round) => {
    const m = keep(new ShaderMaterial({
      uniforms: { uMap: { value: map }, uAlpha: { value: 1 }, uSway: { value: 0 }, uHem: { value: 0 }, uTwist: { value: 0 }, uRound: { value: round } },
      vertexShader: CLOTH_V, fragmentShader: CLOTH_F, side: DoubleSide, transparent: true, toneMapped: false,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }));
    // read by the shadow pass only: a garment throws its own shape
    return Object.assign(m, { map, alphaTest: 0.4 });
  };
  /** @param {number} w @param {number} h @param {number} top share of the height above the origin */
  const sheet = (w, h, top) => {
    const g = keep(new PlaneGeometry(w, h, 14, 20));
    g.translate(0, h * (top - 0.5), 0);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    return g;
  };
  const hung = sheet(PHOTO.w, PHOTO.h, PHOTO.hook);
  const garments = clothes.map((_, i) => {
    const g = new Mesh(hung, cloth(maps[i], PHOTO.w * 0.09));
    g.castShadow = true;
    inner.add(g);
    return g;
  });
  standing.forEach((s, i) => {
    const map = maps[clothes.length + i];
    const b = /** @type {ImageBitmap} */ (map.image);
    const h = (s.w * b.height) / b.width;
    const g = new Mesh(sheet(s.w, h, 0.92), cloth(map, 0));
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = s.turn * RAD;
    g.castShadow = true;
    g.renderOrder = 1;
    inner.add(g);
  });

  // -- the wall and the floor: only what falls on them -------------------------
  const fall = keep(new ShadowMaterial({ color: new Color(tokens.ink), opacity: 0.21 }));
  const flat = keep(new PlaneGeometry(1, 1));
  const wall = new Mesh(flat, fall);
  wall.scale.set(14, 8, 1);
  wall.position.set(0, 4, -D - 0.03);
  const floor = new Mesh(flat, fall);
  floor.scale.set(14, 6, 1);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 3 - D - 0.03);
  const foot = new Mesh(flat, keep(new MeshBasicMaterial({ map: keep(footprint()), color: new Color(tokens.ink), transparent: true, opacity: 0.5, depthWrite: false })));
  foot.scale.set(W * 1.42, D * 2.3, 1);
  foot.rotation.x = -Math.PI / 2;
  foot.position.set(0.05, 0.002, mid + 0.06);
  foot.renderOrder = -1;
  for (const f of [wall, floor]) f.receiveShadow = true;
  inner.add(wall, floor, foot);

  // -- light: one key, high on the left -----------------------------------------
  const key = new DirectionalLight(0xffffff, 3);
  key.position.set(-2.7, 3.75, 5);
  key.target.position.set(0, 1.1, -0.2);
  key.castShadow = true;
  key.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048);
  key.shadow.radius = lite ? 2 : 3.2;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  Object.assign(key.shadow.camera, { left: -2.6, right: 2.9, top: 2.3, bottom: -2.6, near: 1, far: 12 });
  inner.add(key, key.target);
  inner.add(new AmbientLight(0xffffff, 1.75));
  const lamp = new PointLight(0xffffff, 1.5, 3, 1.5); // under the shelf
  lamp.position.set(0, 1.5, 0.35);
  inner.add(lamp);

  let last = "";
  return {
    size({ w, h, m, x, y }) {
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, lite ? 1.75 : 2));
      renderer.setSize(w, h, false);
      // the page's own perspective: `away` metres off, looking at (x, y) of the canvas
      const near = camera.near;
      const far = camera.far;
      const p = EYE.away * m;
      camera.projectionMatrix.set(
        (2 * p) / w, 0, -((2 * x) / w - 1), 0,
        0, (2 * p) / h, -(1 - (2 * y) / h), 0,
        0, 0, -(far + near) / (far - near), (-2 * far * near) / (far - near),
        0, 0, -1, 0,
      );
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    },
    draw({ hung: poses, yaw, pitch, step, doors: open }) {
      room.rotation.set(-pitch * RAD, yaw * RAD, 0);
      room.position.z = PIVOT + step;
      for (const { hinge, s } of doors) hinge.rotation.y = s * open * RAD;
      poses.forEach((q, i) => {
        const g = garments[i];
        g.visible = q.alpha > 0.01;
        g.position.set(q.x, SHELL.rod, q.z);
        g.rotation.y = q.turn * RAD;
        g.renderOrder = 10 - Math.abs(q.x) * 4; // from the ends inwards
        const u = /** @type {ShaderMaterial} */ (g.material).uniforms;
        u.uAlpha.value = q.alpha;
        u.uSway.value = (q.sway ?? 0) * RAD;
        u.uHem.value = (q.hem ?? 0) * RAD;
        u.uTwist.value = (q.twist ?? 0) * RAD;
        g.castShadow = q.alpha > 0.5;
      });
      // looking round moves no shadow
      const now = `${open.toFixed(2)}${poses.map((q) => `${q.x.toFixed(3)}${q.turn.toFixed(1)}${q.alpha > 0.5}`)}`;
      if (now !== last) renderer.shadowMap.needsUpdate = true;
      last = now;
      renderer.render(scene, camera);
    },
    dispose() {
      for (const b of bitmaps) b.close();
      for (const t of trash) t.dispose();
      renderer.forceContextLoss();
    },
  };
}
