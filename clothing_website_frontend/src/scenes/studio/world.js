/**
 * The Studio world (ADR 0021): one transparent WebGL canvas fixed behind a
 * normally scrolling page. The camera follows the page scroll, so 3D props
 * anchored to sections scroll with them, with real depth parallax (nearer
 * props move faster). A needle pulls a black thread that stitches its way
 * down the page between the sections as you scroll.
 *
 * Page ↔ world: the z = 0 plane shows exactly one viewport; `k` world units
 * per CSS px. A prop at depth z (towards the camera) is placed so it sits on
 * its anchor when the anchor is mid-screen.
 *
 * Garments are never drawn here (law 4/7): the canvas is behind the DOM.
 */

import {
  AmbientLight,
  CatmullRomCurve3,
  Color,
  DirectionalLight,
  MeshStandardMaterial,
  Mesh,
  NeutralToneMapping,
  PerspectiveCamera,
  PMREMGenerator,
  Quaternion,
  Scene,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { blend, button, hanger, needle, pin, silk, spool, tape } from "./props.js";

const CAM_Z = 10;
const FOV = 35;
const HALF = Math.tan(((FOV / 2) * Math.PI) / 180);
const RADIAL = 8;

/** @typedef {{ ground: string, ink: string, stone: string, earth: string }} Tokens */

/** @returns {Tokens} */
export function readTokens() {
  const css = getComputedStyle(document.documentElement);
  const get = (/** @type {string} */ k, /** @type {string} */ fb) => css.getPropertyValue(`--${k}`).trim() || fb;
  return { ground: get("ground", "#e4e2dd"), ink: get("ink", "#111111"), stone: get("stone", "#6b6762"), earth: get("earth", "#8a3b1e") };
}

/**
 * @param {HTMLElement} host fixed, full-viewport element
 * @param {HTMLElement} root the page section holding [data-prop] / [data-stitch] anchors
 * @param {{ tokens: Tokens, lite: boolean }} o
 */
export function createWorld(host, root, { tokens, lite }) {
  /** @type {any} */
  let renderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  /** @type {{ dispose(): void }[]} */
  const trash = [];
  const keep = (/** @type {any} */ x) => (trash.push(x), x);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = NeutralToneMapping;
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.appendChild(renderer.domElement);

  const p = { ground: new Color(tokens.ground), ink: new Color(tokens.ink), stone: new Color(tokens.stone), earth: new Color(tokens.earth) };
  const scene = new Scene();
  const pmrem = keep(new PMREMGenerator(renderer));
  const env = keep(pmrem.fromScene(new RoomEnvironment(), 0.04).texture);
  scene.environment = env;
  scene.environmentIntensity = 0.55;

  scene.add(new AmbientLight(0xffffff, 0.35));
  const key = new DirectionalLight(new Color(1, 0.96, 0.9), 2.6);
  key.position.set(-6, 5, 8); // from the left, as everywhere in Fashion Space
  scene.add(key);
  const rim = new DirectionalLight(blend(p.ground, p.earth, 0.3), 1.1);
  rim.position.set(6, -2, -4);
  scene.add(rim);

  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.z = CAM_Z;

  // ---- props, built once; placed on every layout ----
  /** @type {Record<string, () => any>} */
  const make = {
    "button-earth": () => button(keep, p.earth),
    "button-ink": () => button(keep, blend(p.ink, p.earth, 0.1)),
    "button-ground": () => button(keep, blend(p.ground, p.stone, 0.1)),
    spool: () => spool(keep, p, p.ink),
    "spool-earth": () => spool(keep, p, p.earth),
    hanger: () => hanger(keep, p),
    pin: () => pin(keep, p, p.earth),
    "pin-ink": () => pin(keep, p, p.ink),
    tape: () => tape(keep, p, 1),
    "tape-2": () => tape(keep, p, 3),
  };

  /** @type {{ el: HTMLElement, obj: any, depth: number, scale: number, spin: number, phase: number, base: Vector3, rot: Vector3 }[]} */
  const props = [];
  for (const el of /** @type {HTMLElement[]} */ ([...root.querySelectorAll("[data-prop]")])) {
    const kind = el.dataset.prop ?? "";
    if (kind === "silk" || !make[kind]) continue;
    const obj = make[kind]();
    scene.add(obj);
    props.push({
      el,
      obj,
      depth: Number(el.dataset.depth ?? 1.5),
      scale: Number(el.dataset.scale ?? 1),
      spin: Number(el.dataset.spin ?? 0.3),
      phase: props.length * 1.7,
      base: new Vector3(),
      rot: new Vector3(Number(el.dataset.rx ?? 0.3), Number(el.dataset.ry ?? 0.4), Number(el.dataset.rz ?? 0)),
    });
  }

  const silkEl = /** @type {HTMLElement | null} */ (root.querySelector('[data-prop="silk"]'));
  const cloth = silkEl ? silk(keep, p, { w: 5.2, h: 4.2, segX: lite ? 50 : 110, segY: lite ? 34 : 72 }) : null;
  if (cloth) {
    cloth.mesh.rotation.set(-0.2, 0.35, -0.5);
    scene.add(cloth.mesh);
  }

  // ---- the thread and its needle ----
  const needleObj = needle(keep, p);
  scene.add(needleObj);
  const threadMat = keep(new MeshStandardMaterial({ color: blend(p.ink, p.earth, 0.08), roughness: 0.55 }));
  /** @type {any} */
  let thread = null;
  /** @type {any} */
  let curve = null;
  /** @type {number[]} page-y of evenly spaced samples along the thread */
  let sampleY = [];
  const SEGS = 1400;
  let head = 0; // 0–1 along the thread, smoothed

  let vw = 1;
  let vh = 1;
  let k = 1;

  /** World position for a page point at depth z (sits on it when mid-screen). */
  function toWorld(/** @type {number} */ px, /** @type {number} */ py, /** @type {number} */ z) {
    const d = (CAM_Z - z) / CAM_Z;
    return new Vector3((px - vw / 2) * k * d, -py * k, z);
  }

  function layout() {
    vw = Math.max(1, host.clientWidth);
    vh = Math.max(1, host.clientHeight);
    renderer.setSize(vw, vh);
    camera.aspect = vw / vh;
    camera.updateProjectionMatrix();
    k = (2 * CAM_Z * HALF) / vh;
    const sy = window.scrollY;

    for (const pr of props) {
      const r = pr.el.getBoundingClientRect();
      pr.base.copy(toWorld(r.left + r.width / 2, r.top + sy + r.height / 2, pr.depth));
      const s = pr.scale * Math.min(1.25, Math.max(0.55, vw / 1200));
      pr.obj.scale.setScalar(s);
    }
    if (cloth && silkEl) {
      const r = silkEl.getBoundingClientRect();
      cloth.mesh.position.copy(toWorld(r.left + r.width / 2, r.top + sy + r.height / 2, -2.5));
      cloth.mesh.scale.setScalar(Math.max(0.6, Math.min(1.3, vw / 1100)));
    }

    // thread: through every [data-stitch] anchor, with a small loop at each
    const pts = [];
    for (const el of /** @type {HTMLElement[]} */ ([...root.querySelectorAll("[data-stitch]")])) {
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + sy + r.height / 2;
      const z = Number(el.dataset.stitch || 0);
      pts.push(toWorld(x, y, z));
      if (el.hasAttribute("data-loop")) {
        const c = toWorld(x, y + 40, z);
        const rad = 40 * k;
        for (let a = 0.5; a < Math.PI * 2; a += Math.PI / 3) pts.push(new Vector3(c.x + rad * Math.sin(a), c.y + rad * Math.cos(a), z + 0.3 * Math.sin(a)));
      }
    }
    if (thread) {
      scene.remove(thread);
      thread.geometry.dispose();
      thread = null;
    }
    if (pts.length >= 2) {
      curve = new CatmullRomCurve3(pts, false, "centripetal");
      const geo = new TubeGeometry(curve, SEGS, 0.022, RADIAL, false);
      thread = new Mesh(geo, threadMat);
      scene.add(thread);
      sampleY = curve.getSpacedPoints(SEGS).map((/** @type {Vector3} */ v) => -v.y / k);
    }
  }

  /** Thread length (0–1) whose page-y has reached `y`. */
  function reach(/** @type {number} */ y) {
    let lo = 0;
    let hi = sampleY.length - 1;
    if (hi < 0) return 0;
    // the thread can go up a little in its loops; use the first sample past y
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (Math.min(...sampleY.slice(mid, Math.min(sampleY.length, mid + 40))) < y) lo = mid + 1;
      else hi = mid;
    }
    return lo / (sampleY.length - 1);
  }

  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const pointer = { x: 0, y: 0 };
  const cam = { x: 0, y: 0 };

  /**
   * One frame.
   * @param {number} t seconds
   * @param {{ reduced: boolean }} o
   * @returns {boolean} still settling (keep animating)
   */
  function frame(t, { reduced }) {
    const sy = window.scrollY;
    const tx = reduced ? 0 : pointer.x * 0.25;
    const ty = reduced ? 0 : pointer.y * 0.18;
    cam.x += (tx - cam.x) * 0.06;
    cam.y += (ty - cam.y) * 0.06;
    camera.position.set(cam.x, -(sy + vh / 2) * k + cam.y, CAM_Z);
    camera.lookAt(cam.x * 0.4, -(sy + vh / 2) * k, 0);

    const time = reduced ? 0 : t;
    for (const pr of props) {
      pr.obj.position.set(pr.base.x, pr.base.y + (reduced ? 0 : Math.sin(time * 0.8 + pr.phase) * 0.12), pr.base.z);
      pr.obj.rotation.set(
        pr.rot.x + (reduced ? 0 : Math.sin(time * 0.5 + pr.phase) * 0.25 + pointer.y * 0.3),
        pr.rot.y + time * pr.spin + sy * 0.0015 * pr.spin + pointer.x * 0.4,
        pr.rot.z + (reduced ? 0 : Math.cos(time * 0.4 + pr.phase) * 0.12),
      );
    }
    if (cloth) cloth.wave(time + 3, pointer);

    let settling = false;
    if (thread && curve) {
      const goal = reach(sy + vh * 0.62);
      head = reduced ? goal : head + (goal - head) * 0.1;
      if (Math.abs(goal - head) > 0.0005) settling = true;
      else head = goal;
      const seg = Math.max(1, Math.round(head * SEGS));
      thread.geometry.setDrawRange(0, seg * RADIAL * 6);
      const at = Math.min(1, seg / SEGS);
      const pt = curve.getPointAt(at);
      const tan = curve.getTangentAt(at);
      q.setFromUnitVectors(up, tan);
      needleObj.quaternion.copy(q);
      needleObj.position.copy(pt);
      needleObj.scale.setScalar(Math.min(1.2, Math.max(0.7, vw / 1200)));
    }
    renderer.render(scene, camera);
    return settling;
  }

  layout();

  return {
    layout,
    frame,
    /** @param {number} x −1…1 @param {number} y −1…1 */
    point(x, y) {
      pointer.x = x;
      pointer.y = y;
    },
    hasCloth: Boolean(cloth),
    canvas: renderer.domElement,
    dispose() {
      if (thread) thread.geometry.dispose();
      for (const x of trash) x.dispose?.();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

/** @typedef {NonNullable<ReturnType<typeof createWorld>>} World */
