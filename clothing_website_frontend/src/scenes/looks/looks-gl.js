/**
 * The line of people with depth (ADR 0042): the same measurements as the page's CSS 3D
 * (plan.js), with a sun that sets and rises, people who have a front and sides, the long
 * shadows of a low sun, and hills in haze. It stands on the page's own colour.
 *
 * The people are photographs. Their pixels go to the screen as they are: never lit,
 * tinted, tone-mapped or shadowed (law 4); each is only bent outwards a little, as a
 * body is round, so leaning shows it. Nothing walks but the whole photo.
 * Colours here are plain screen numbers, mixed as CSS mixes them, so the canvas and the
 * page around it are one room. Loaded lazily, drawn only when something moved, freed by dispose().
 */

import {
  CanvasTexture, CircleGeometry, Color, CustomBlending, DirectionalLight, DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter,
  LinearSRGBColorSpace, Mesh, MeshBasicMaterial, NoColorSpace, OneFactor, OneMinusSrcAlphaFactor, PCFShadowMap, PerspectiveCamera, Plane,
  PlaneGeometry, Scene, ShaderMaterial, ShadowMaterial, Shape, ShapeGeometry, Texture, Vector3, WebGLRenderer,
} from "three";
import { dusk, EYE, FRAME, HILLS, mix, rgb, ridge, ROOM, SUN, WIDE } from "./plan.js";

const RAD = Math.PI / 180;
/** You lean round this depth, a step behind whoever is in front. */
export const PIVOT = -1;
/** How far a body comes out of its photo, metres. */
const ROUND = 0.15;

const PERSON_V = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const PERSON_F = `
uniform sampler2D uMap;
uniform float uAlpha, uMirror;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uMap, vUv, -0.5);
  if (c.a < 0.01) discard;
  // on the floor only the shoes and a little more, fading
  float k = uMirror > 0.0 ? uMirror * pow(clamp((vUv.y - 0.66) / 0.32, 0.0, 1.0), 1.6) : 1.0;
  gl_FragColor = c * uAlpha * k;
}`;
const HILL_V = `
varying float vHigh;
void main() {
  vHigh = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const HILL_F = `
uniform vec3 uHill, uRoom;
varying float vHigh;
void main() { gl_FragColor = vec4(mix(uRoom, uHill, smoothstep(0.0, 0.75, vHigh)), 1.0); }`;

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

/** A body's roundness, read off its own outline: thick in the middle, nothing at the edge. @param {ImageBitmap} photo @param {number} nx @param {number} ny */
function body(photo, nx, ny) {
  const c = document.createElement("canvas");
  c.width = nx + 1;
  c.height = ny + 1;
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d", { willReadFrequently: true }));
  x.imageSmoothingQuality = "high";
  x.drawImage(photo, 0, 0, nx + 1, ny + 1);
  const px = x.getImageData(0, 0, nx + 1, ny + 1).data;
  let a = Float32Array.from({ length: (nx + 1) * (ny + 1) }, (_, i) => px[i * 4 + 3] / 255);
  const solid = a;
  for (let pass = 0; pass < 5; pass++) {
    const b = new Float32Array(a.length);
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        let sum = 0;
        for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) sum += a[Math.min(ny, Math.max(0, j + v)) * (nx + 1) + Math.min(nx, Math.max(0, i + u))];
        b[j * (nx + 1) + i] = (sum / 9) * (0.35 + 0.65 * solid[j * (nx + 1) + i]);
      }
    a = b;
  }
  const most = Math.max(...a, 0.001);
  return a.map((v) => Math.sin(Math.min(1, v / most) * (Math.PI / 2)) * ROUND);
}

/** The dark that gathers under a pair of shoes. */
function footprint() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
  const d = x.createImageData(64, 64);
  for (let i = 0; i < 64 * 64; i++) {
    d.data.fill(255, i * 4, i * 4 + 3);
    d.data[i * 4 + 3] = 255 * Math.max(0, 1 - Math.hypot(((i % 64) - 31.5) / 32, (Math.floor(i / 64) - 31.5) / 32)) ** 1.8;
  }
  x.putImageData(d, 0, 0);
  return new CanvasTexture(c);
}

/**
 * @typedef {{ x: number, z: number, turn: number, alpha: number, up: number, roll: number }} Standing metres and degrees
 * @typedef {{ w: number, h: number, m: number, x: number, y: number }} Stage CSS px: the canvas, a metre, and where the eye looks
 * @typedef {{ line: Standing[], yaw: number, nod: number, step: number, tone: number[], from: number[], next: number[], go: number }} View step = metres nearer; tone = 0–1, the room's; from → next = the two people's it lies between, `go` of the way
 */

/**
 * Build it. Resolves once every photo is on the GPU, so nothing pops in.
 * @param {HTMLCanvasElement} canvas
 * @param {{ people: HTMLImageElement[], tokens: { ground: string, ink: string }, lite: boolean }} what
 * @returns {Promise<{ size: (s: Stage) => void, warm: () => Promise<void>, lost: () => boolean, draw: (v: View) => void, dispose: () => void }>}
 */
export async function buildLooks(canvas, { people, tokens, lite }) {
  /** @type {{ dispose(): void }[]} */
  const trash = [];
  const keep = /** @template {{ dispose(): void }} T @param {T} x @returns {T} */ (x) => (trash.push(x), x);
  const [ground, ink] = [rgb(tokens.ground), rgb(tokens.ink)];
  const bitmaps = await Promise.all(people.map(photoOf));

  const renderer = keep(new WebGLRenderer({ canvas, alpha: true, antialias: true, failIfMajorPerformanceCaveat: true, powerPreference: "high-performance" }));
  renderer.outputColorSpace = LinearSRGBColorSpace; // plain numbers in, the same numbers out
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.localClippingEnabled = true;
  renderer.setClearColor(0, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.5, 60);
  camera.position.set(0, EYE.y, EYE.away);
  const room = new Group();
  const inner = new Group();
  room.position.set(0, EYE.y, PIVOT);
  inner.position.set(0, -EYE.y, -PIVOT);
  room.add(inner);
  scene.add(room);

  // -- the hills ----------------------------------------------------------------
  const hills = HILLS.map((h, k) => {
    const tops = ridge(h.seed, lite ? 90 : 180);
    const s = new Shape();
    s.moveTo(-0.5, 0);
    tops.forEach((v, i) => s.lineTo(i / (tops.length - 1) - 0.5, 0.04 + v * 0.96));
    s.lineTo(0.5, 0);
    const mat = keep(new ShaderMaterial({ uniforms: { uHill: { value: new Color() }, uRoom: { value: new Color() } }, vertexShader: HILL_V, fragmentShader: HILL_F, depthWrite: false }));
    const mesh = new Mesh(keep(new ShapeGeometry(s)), mat);
    mesh.position.set(0, EYE.y - 0.35, h.z);
    mesh.renderOrder = -20 + k;
    inner.add(mesh);
    return { mesh, mat, ...h };
  });

  // -- the sun -------------------------------------------------------------------
  const far = (EYE.away - SUN.z) / EYE.away; // a metre as seen, out there
  const disc = keep(new MeshBasicMaterial({ depthWrite: false, clippingPlanes: [new Plane(new Vector3(0, 1, 0), -EYE.y)] })); // nothing of it below the horizon
  const sunrise = new Mesh(keep(new CircleGeometry(1, lite ? 72 : 128)), disc);
  sunrise.scale.setScalar(SUN.r * far);
  sunrise.renderOrder = -19.5; // before the far hills, behind the near ones
  inner.add(sunrise);
  const flat = keep(new PlaneGeometry(1, 1));

  // -- the people ---------------------------------------------------------------------
  const [nx, ny] = lite ? [28, 36] : [48, 62];
  const print = keep(footprint());
  const under = keep(new MeshBasicMaterial({ map: print, transparent: true, opacity: 0.42, depthWrite: false }));
  const line = bitmaps.map((b) => {
    const t = keep(new Texture(b));
    t.flipY = false; // a bitmap is already the right way up; the geometry's uv runs down
    t.premultiplyAlpha = false; // done while unpacking
    t.colorSpace = NoColorSpace;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    const g = keep(new PlaneGeometry(FRAME.w, FRAME.h, nx, ny));
    g.translate(0, FRAME.h / 2 - FRAME.floor, 0);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    const at = /** @type {any} */ (g.attributes.position);
    body(b, nx, ny).forEach((z, i) => at.setZ(i, z));
    const cloth = (/** @type {number} */ mirror) => {
      const mat = keep(new ShaderMaterial({
        uniforms: { uMap: { value: t }, uAlpha: { value: 1 }, uMirror: { value: mirror } }, vertexShader: PERSON_V, fragmentShader: PERSON_F,
        side: DoubleSide, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      }));
      return Object.assign(mat, { map: t, alphaTest: 0.4 }); // read by the shadow pass only
    };
    const person = new Mesh(g, cloth(0));
    person.castShadow = true;
    const mirror = new Mesh(g, cloth(0.2));
    mirror.scale.y = -1;
    const foot = new Mesh(flat, under);
    foot.rotation.x = -Math.PI / 2;
    foot.scale.set(0.95, 0.5, 1);
    foot.position.y = 0.002;
    const spot = new Group();
    spot.add(mirror, foot, person);
    inner.add(spot);
    return { spot, person, mirror, foot, map: t };
  });

  // -- the floor: only the shadows that fall on it --------------------------------------
  const fall = keep(new ShadowMaterial({ opacity: 0.3, depthWrite: false }));
  const floor = new Mesh(flat, fall);
  floor.rotation.x = -Math.PI / 2;
  floor.scale.set(18, 12, 1);
  floor.position.set(0, 0, -3);
  floor.receiveShadow = true;
  floor.renderOrder = -4;
  inner.add(floor);

  // the sun, low on the left and in front of them (law: one key, from the left)
  const sun = new DirectionalLight(0xffffff, 1);
  sun.position.set(-5.2, 5.4, 4.6);
  sun.target.position.set(0, 0, -2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048);
  sun.shadow.radius = lite ? 2 : 4;
  sun.shadow.bias = -0.001;
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 4.6, bottom: -4.6, near: 0.5, far: 20 });
  inner.add(sun, sun.target);

  const breath = () => new Promise((go) => setTimeout(go));
  return {
    lost: () => renderer.getContext().isContextLost(),
    /** Everything the first picture needs, a little at a time, so the page never stands still for it. After size(). */
    async warm() {
      await renderer.compileAsync(scene, camera);
      for (const t of line.map((p) => p.map)) {
        await breath();
        renderer.initTexture(t);
      }
      await breath();
    },
    size(s) {
      const { w, h, m, x, y } = s;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, lite ? 1.75 : 2));
      renderer.setSize(w, h, false);
      // the page's own perspective: `away` metres off, looking at (x, y) of the canvas
      const [near, far] = [camera.near, camera.far];
      const p = EYE.away * m;
      camera.projectionMatrix.set(
        (2 * p) / w, 0, -((2 * x) / w - 1), 0,
        0, (2 * p) / h, -(1 - (2 * y) / h), 0,
        0, 0, -(far + near) / (far - near), (-2 * far * near) / (far - near),
        0, 0, -1, 0,
      );
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      for (const q of hills) {
        const px = p / (EYE.away - q.z);
        q.mesh.scale.set((w / px) * WIDE, q.high + 0.35, 1); // wide enough to lean
      }
    },
    draw({ line: places, yaw, nod, step, tone, from, next, go }) {
      room.rotation.set(-nod * RAD, yaw * RAD, 0);
      room.position.z = PIVOT + step;
      const wall = mix(ground, tone, ROOM);
      const set = (/** @type {Color} */ c, /** @type {number[]} */ v) => c.setRGB(v[0], v[1], v[2]);
      for (const q of hills) {
        set(q.mat.uniforms.uHill.value, mix(ground, tone, q.share));
        set(q.mat.uniforms.uRoom.value, wall);
      }
      const { down, share } = dusk(go);
      set(disc.color, mix(ground, mix(from, next, share), SUN.share));
      sunrise.position.set(0, EYE.y + (SUN.y - down - EYE.y) * far, SUN.z);
      set(fall.color, mix(tone, ink, 0.55));
      set(under.color, mix(tone, ink, 0.8));
      places.forEach((q, i) => {
        const p = line[i];
        p.spot.visible = q.alpha > 0.01;
        p.spot.position.set(q.x, 0, q.z);
        p.person.position.y = q.up;
        p.mirror.position.y = -q.up;
        p.person.rotation.set(0, q.turn * RAD, -q.roll * RAD);
        p.mirror.rotation.set(0, q.turn * RAD, q.roll * RAD);
        const order = Math.round(q.z * 100) / 100; // far ones first
        p.mirror.renderOrder = p.foot.renderOrder = order * 0.1;
        p.person.renderOrder = 10 + order;
        for (const g of [p.person, p.mirror]) /** @type {ShaderMaterial} */ (g.material).uniforms.uAlpha.value = q.alpha;
        p.person.castShadow = q.alpha > 0.5;
      });
      renderer.render(scene, camera);
    },
    dispose() {
      for (const b of bitmaps) b.close();
      for (const t of trash) t.dispose();
      renderer.forceContextLoss();
    },
  };
}
