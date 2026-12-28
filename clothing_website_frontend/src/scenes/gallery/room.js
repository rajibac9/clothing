/**
 * The Gallery room in three.js (ADR 0019; A CHARTER §3–§5). Built from code,
 * no downloaded models: a lime-plaster wall with Newari arched niches and sal
 * frames, Patan-brick pilasters and floor, a timber lintel, one pale plinth
 * per bay, and one raking key from the left (24° up, 50° to the wall) whose
 * shadows fall right. Every colour comes from the store's four tokens.
 *
 * The prints are NOT drawn here: each is a DOM <img> pinned onto its frame
 * (pin.js). This module only says where the frame's corners land on screen.
 * Loaded lazily after the page is interactive; dispose() frees everything.
 */

import {
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  Shape,
  Path,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { bayX, PRINT_Z, printW, ROOM } from "./path.js";

/** @typedef {{ ground: string, ink: string, stone: string, earth: string }} Tokens */
/** @typedef {"t1" | "t2"} Tier */

const DEG = Math.PI / 180;

/**
 * A seeded random, so the plaster and the bricks look the same on every visit.
 * @param {number} seed
 */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Lime plaster: near-white with soft trowel marks (multiplies the wall colour).
 * @returns {HTMLCanvasElement}
 */
function plasterCanvas() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
  const r = rng(7);
  g.fillStyle = "rgb(246,246,246)";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 520; i++) {
    const v = r() < 0.5 ? 232 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${0.04 + r() * 0.05})`;
    g.beginPath();
    g.ellipse(r() * 512, r() * 512, 20 + r() * 70, 8 + r() * 26, r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

/**
 * Patan brick, running bond with thin dark joints (multiplies the brick colour).
 * @returns {HTMLCanvasElement}
 */
function brickCanvas() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
  const r = rng(11);
  const bw = 128;
  const bh = 42;
  g.fillStyle = "rgb(170,168,166)";
  g.fillRect(0, 0, 512, 512);
  for (let row = 0; row * bh < 512; row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let x = -bw; x < 512 + bw; x += bw) {
      const v = 212 + Math.floor(r() * 36);
      g.fillStyle = `rgb(${v},${Math.floor(v * 0.97)},${Math.floor(v * 0.95)})`;
      g.fillRect(x + off + 1.5, row * bh + 1.5, bw - 3, bh - 3);
      for (let k = 0; k < 14; k++) {
        const w = 190 + Math.floor(r() * 60);
        g.fillStyle = `rgba(${w},${w},${w},0.25)`;
        g.fillRect(x + off + 2 + r() * (bw - 8), row * bh + 2 + r() * (bh - 6), 2 + r() * 5, 1 + r() * 2);
      }
    }
  }
  return c;
}

/**
 * Read the store's four colours from the page (law 2: no fifth colour).
 * @returns {Tokens}
 */
export function readTokens() {
  const css = getComputedStyle(document.documentElement);
  const get = (/** @type {string} */ k, /** @type {string} */ fb) => css.getPropertyValue(`--${k}`).trim() || fb;
  return { ground: get("ground", "#e4e2dd"), ink: get("ink", "#111111"), stone: get("stone", "#6b6762"), earth: get("earth", "#8a3b1e") };
}

/**
 * Build the room into `host`. Returns null if WebGL cannot start.
 * @param {HTMLElement} host
 * @param {{ aspects: number[], tokens: Tokens, tier: Tier }} o
 */
export function createRoom(host, { aspects, tokens, tier }) {
  /** @type {WebGLRenderer} */
  let renderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance", alpha: false });
  } catch {
    return null;
  }
  /** @type {{ dispose(): void }[]} */
  const trash = [];
  const keep = /** @template {{ dispose(): void }} T @param {T} x @returns {T} */ (x) => (trash.push(x), x);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier === "t2" ? 2 : 1.5));
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  // colours: tokens and color-mix-style blends of them, nothing else
  const ground = new Color(tokens.ground);
  const ink = new Color(tokens.ink);
  const stone = new Color(tokens.stone);
  const earth = new Color(tokens.earth);
  const blend = (/** @type {Color} */ a, /** @type {Color} */ b, /** @type {number} */ t) => a.clone().lerp(b, t);
  // lime: the page's own ground; brick: earth quietened by stone and ground;
  // sal: near-ink with a little earth; floor: darker, quieter brick
  const lime = ground.clone();
  const brick = blend(blend(earth, stone, 0.45), ground, 0.18);
  const timber = blend(ink, earth, 0.16);
  const floorBrick = blend(blend(earth, ink, 0.45), stone, 0.35);

  const scene = new Scene();
  scene.background = ground.clone();

  const n = aspects.length;
  const x0 = bayX(0) - ROOM.spacing / 2 - 1.7;
  const x1 = bayX(n - 1) + ROOM.spacing / 2 + 1.7;
  const len = x1 - x0;
  const mid = (x0 + x1) / 2;

  // textures
  const plasterMap = keep(new CanvasTexture(plasterCanvas()));
  plasterMap.colorSpace = SRGBColorSpace;
  plasterMap.wrapS = plasterMap.wrapT = RepeatWrapping;
  plasterMap.repeat.set(0.45, 0.45);
  const brickMap = keep(new CanvasTexture(brickCanvas()));
  brickMap.colorSpace = SRGBColorSpace;
  brickMap.wrapS = brickMap.wrapT = RepeatWrapping;
  brickMap.anisotropy = tier === "t2" ? renderer.capabilities.getMaxAnisotropy() : 1;
  // brick canvas = 1 m square: bricks 25 × 8 cm
  const floorMap = keep(brickMap.clone());
  floorMap.repeat.set(len + 80, 60);
  floorMap.needsUpdate = true;
  const pilasterMap = keep(brickMap.clone());
  pilasterMap.repeat.set(0.42, ROOM.wallH);
  pilasterMap.needsUpdate = true;
  const backMap = keep(plasterMap.clone());
  backMap.repeat.set(len * 0.45, ROOM.wallH * 0.45);
  backMap.needsUpdate = true;

  const mPlaster = keep(new MeshStandardMaterial({ color: lime, map: plasterMap, bumpMap: plasterMap, bumpScale: 0.12, roughness: 0.96 }));
  const mBack = keep(new MeshStandardMaterial({ color: blend(lime, stone, 0.04), map: backMap, roughness: 0.97 }));
  const mPlinth = keep(new MeshStandardMaterial({ color: ground.clone(), roughness: 0.9 }));
  const mMount = keep(new MeshStandardMaterial({ color: ground.clone(), roughness: 0.85 }));
  const mTimber = keep(new MeshStandardMaterial({ color: timber, roughness: 0.72 }));
  const mBrick = keep(new MeshStandardMaterial({ color: brick, map: pilasterMap, roughness: 0.92 }));
  const mFloor = keep(new MeshStandardMaterial({ color: floorBrick, map: floorMap, roughness: 0.88 }));

  /**
   * @param {any} geo three BufferGeometry
   * @param {any} mat three Material
   * @param {[number, number, number]} at
   * @param {{ cast?: boolean, receive?: boolean }} [o]
   */
  const add = (geo, mat, at, { cast = true, receive = true } = {}) => {
    keep(geo);
    const m = new Mesh(geo, mat);
    m.position.set(...at);
    m.castShadow = cast;
    m.receiveShadow = receive;
    scene.add(m);
    return m;
  };

  // the wall with its arched niches
  const hw = ROOM.openW / 2;
  const wall = new Shape();
  wall.moveTo(x0, 0);
  wall.lineTo(x1, 0);
  wall.lineTo(x1, ROOM.wallH);
  wall.lineTo(x0, ROOM.wallH);
  wall.lineTo(x0, 0);
  for (let i = 0; i < n; i++) {
    const x = bayX(i);
    const hole = new Path();
    hole.moveTo(x - hw, ROOM.sill);
    hole.lineTo(x - hw, ROOM.spring);
    hole.absarc(x, ROOM.spring, hw, Math.PI, 0, true);
    hole.lineTo(x + hw, ROOM.sill);
    hole.lineTo(x - hw, ROOM.sill);
    wall.holes.push(hole);
  }
  const wallGeo = new ExtrudeGeometry(wall, { depth: ROOM.recess, bevelEnabled: false, curveSegments: 48 });
  add(wallGeo, mPlaster, [0, 0, -ROOM.recess]); // extrude UVs are in metres: plaster tiles every 2.2 m

  // niche back wall
  add(new PlaneGeometry(len, ROOM.wallH), mBack, [mid, ROOM.wallH / 2, -ROOM.recess + 0.001], { cast: false });

  // per bay: carved timber arch frame, sill board, print frame, plinth
  const ring = 0.09;
  for (let i = 0; i < n; i++) {
    const x = bayX(i);
    const s = new Shape();
    const ho = hw + ring;
    s.moveTo(x - ho, ROOM.sill - 0.06);
    s.lineTo(x - ho, ROOM.spring);
    s.absarc(x, ROOM.spring, ho, Math.PI, 0, true);
    s.lineTo(x + ho, ROOM.sill - 0.06);
    s.lineTo(x + hw, ROOM.sill - 0.06);
    s.lineTo(x + hw, ROOM.spring);
    s.absarc(x, ROOM.spring, hw, 0, Math.PI, false);
    s.lineTo(x - hw, ROOM.sill - 0.06);
    s.lineTo(x - ho, ROOM.sill - 0.06);
    add(new ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: false, curveSegments: 48 }), mTimber, [0, 0, 0]);
    add(new BoxGeometry(ROOM.openW + 2 * ring + 0.06, 0.06, ROOM.recess + 0.09), mTimber, [x, ROOM.sill - 0.03, -ROOM.recess / 2 + 0.045]);

    // frame: a pale mount with the print on it, inside a thin sal lip
    const pw = printW(aspects[i]);
    const cy = ROOM.printBottom + ROOM.printH / 2;
    const mw = pw + 2 * ROOM.mat;
    const mh = ROOM.printH + 2 * ROOM.mat;
    const depth = ROOM.frame + ROOM.lip;
    const zb = -ROOM.recess + depth / 2;
    const b = ROOM.border;
    add(new BoxGeometry(mw, mh, ROOM.frame), mMount, [x, cy, PRINT_Z - ROOM.frame / 2]);
    add(new BoxGeometry(mw + 2 * b, b, depth), mTimber, [x, cy + mh / 2 + b / 2, zb]);
    add(new BoxGeometry(mw + 2 * b, b, depth), mTimber, [x, cy - mh / 2 - b / 2, zb]);
    add(new BoxGeometry(b, mh, depth), mTimber, [x - mw / 2 - b / 2, cy, zb]);
    add(new BoxGeometry(b, mh, depth), mTimber, [x + mw / 2 + b / 2, cy, zb]);

    const p = ROOM.plinth;
    add(new BoxGeometry(p.w, p.h, p.d), mPlinth, [x, p.h / 2, p.gap + p.d / 2]);
  }

  // Patan-brick pilasters on the piers
  for (let i = 0; i <= n; i++) {
    const x = bayX(i) - ROOM.spacing / 2;
    add(new BoxGeometry(0.42, ROOM.wallH, 0.1), mBrick, [x, ROOM.wallH / 2, 0.05]);
  }

  // timber lintel, cornice and skirting
  add(new BoxGeometry(len, 0.2, 0.12), mTimber, [mid, 3.86, 0.06]);
  add(new BoxGeometry(len, 0.12, 0.2), mTimber, [mid, ROOM.wallH - 0.06, 0.1]);
  add(new BoxGeometry(len, 0.12, 0.03), mTimber, [mid, 0.06, 0.015], { cast: false });

  // ceiling: lime boards on sal joists running out from the wall (Newari
  // interiors), so the room is closed above in every framing
  // the floor and wall bounce light up into it: a flat bounce term, no glow
  const mCeiling = keep(new MeshStandardMaterial({ color: ground.clone(), emissive: blend(ground, stone, 0.3), emissiveIntensity: 0.6, roughness: 0.95 }));
  const ceiling = add(new PlaneGeometry(len + 80, 60), mCeiling, [mid, ROOM.wallH + 0.12, 30 - ROOM.recess], { cast: false });
  ceiling.rotation.x = Math.PI / 2;
  const joist = keep(new BoxGeometry(0.1, 0.12, 60));
  for (let x = x0 - 40; x <= x1 + 40; x += 0.9) {
    const j = new Mesh(joist, mTimber);
    j.position.set(x, ROOM.wallH + 0.06, 30 - ROOM.recess);
    scene.add(j);
  }

  // brick floor
  const floor = add(new PlaneGeometry(len + 80, 60), mFloor, [mid, 0, 30], { cast: false });
  floor.rotation.x = -Math.PI / 2;

  // light: one raking key from the left, a quiet fill (A CHARTER §5)
  const key = new DirectionalLight(new Color(1, 0.96, 0.91), 3.4);
  const el = 24 * DEG;
  const az = 50 * DEG;
  const dir = new Vector3(-Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  key.target.position.set(mid, 1.6, 0);
  key.position.copy(key.target.position).addScaledVector(dir, 30);
  key.castShadow = true;
  const half = len / 2 + 5;
  const sc = key.shadow.camera;
  sc.left = -half;
  sc.right = half;
  sc.top = half;
  sc.bottom = -half;
  sc.near = 1;
  sc.far = 70;
  key.shadow.mapSize.set(tier === "t2" ? 4096 : 2048, tier === "t2" ? 4096 : 2048);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = tier === "t2" ? 5 : 3;
  scene.add(key, key.target);
  // fill: sky from the page's ground, bounce a neutral stone (an earth bounce
  // turned every downward face rust)
  scene.add(new HemisphereLight(ground.clone(), blend(ground, stone, 0.55), 1.6));

  const camera = new PerspectiveCamera(ROOM.fov, 1, 0.05, 200);
  let w = 1;
  let h = 1;

  /** Keep the canvas the size of its host. */
  function resize() {
    w = Math.max(1, host.clientWidth);
    h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();

  const tmp = new Vector3();
  const toCam = new Vector3();

  return {
    renderer,
    /** Viewport in CSS px. */
    size: () => ({ w, h }),
    resize,
    /**
     * @param {[number, number, number]} pos
     * @param {[number, number, number]} target
     */
    look(pos, target) {
      camera.position.set(...pos);
      camera.lookAt(...target);
      camera.updateMatrixWorld();
    },
    render() {
      renderer.render(scene, camera);
    },
    /**
     * Bay i's print corners in CSS px (TL, TR, BL, BR), and how square-on the
     * camera sees it (cos of the view angle). Null when any corner is behind.
     * @param {number} i
     * @returns {{ quad: [number, number][], facing: number } | null}
     */
    corners(i) {
      const x = bayX(i);
      const pw = printW(aspects[i]) / 2;
      const top = ROOM.printBottom + ROOM.printH;
      const pts = [
        [x - pw, top],
        [x + pw, top],
        [x - pw, ROOM.printBottom],
        [x + pw, ROOM.printBottom],
      ];
      /** @type {[number, number][]} */
      const quad = [];
      for (const [px, py] of pts) {
        tmp.set(px, py, PRINT_Z + 0.0005).applyMatrix4(camera.matrixWorldInverse);
        if (tmp.z > -camera.near) return null;
        tmp.applyMatrix4(camera.projectionMatrix);
        quad.push([((tmp.x + 1) / 2) * w, ((1 - tmp.y) / 2) * h]);
      }
      toCam.set(camera.position.x - x, camera.position.y - (ROOM.printBottom + ROOM.printH / 2), camera.position.z - PRINT_Z).normalize();
      return { quad, facing: toCam.z };
    },
    dispose() {
      for (const t of trash) t.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

/** @typedef {NonNullable<ReturnType<typeof createRoom>>} Room */
