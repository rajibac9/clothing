/**
 * Studio props (ADR 0021): the tailor's things that float between the
 * sections — buttons, a thread spool, a hanger, pins, a needle, a measuring
 * tape — and the silk behind the hero. Built from code, no models, nothing
 * generated (law 7: these are props, never garments). Colours come from the
 * store's tokens. Every factory returns a three Object3D; geometry, materials
 * and textures are pushed to `keep` so the world can dispose them.
 */

import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";

/** @typedef {any} Color three Color */
/** @typedef {{ ground: Color, ink: Color, stone: Color, earth: Color }} Palette */
/** @typedef {(x: any) => any} Keep */

/**
 * @param {Color} a
 * @param {Color} b
 * @param {number} t
 */
export const blend = (a, b, t) => a.clone().lerp(b, t);

/** @param {Keep} keep @param {Palette} p */
function metal(keep, p) {
  return keep(new MeshStandardMaterial({ color: blend(p.ground, p.stone, 0.35), metalness: 1, roughness: 0.22 }));
}

/**
 * A four-hole sewing button with a raised rim.
 * @param {Keep} keep
 * @param {Color} color
 */
export function button(keep, color) {
  const s = new Shape();
  s.absarc(0, 0, 0.5, 0, Math.PI * 2, false);
  for (const [x, y] of [[-0.13, -0.13], [0.13, -0.13], [0.13, 0.13], [-0.13, 0.13]]) {
    const h = new Path();
    h.absarc(x, y, 0.065, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const geo = keep(new ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 5, curveSegments: 48 }));
  geo.center();
  const mat = keep(new MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12 }));
  const g = new Group();
  g.add(new Mesh(geo, mat));
  const rim = new Mesh(keep(new TorusGeometry(0.4, 0.035, 12, 64)), mat);
  rim.position.z = 0.09;
  g.add(rim);
  return g;
}

/**
 * Fine winding lines for thread on a spool (a bump and colour map).
 * @param {Keep} keep
 */
function windingTexture(keep) {
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 256;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
  for (let y = 0; y < 256; y += 2) {
    const v = 200 + ((y * 37) % 55);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(0, y, 8, 1);
    g.fillStyle = "rgb(150,150,150)";
    g.fillRect(0, y + 1, 8, 1);
  }
  const t = keep(new CanvasTexture(c));
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(1, 3);
  return t;
}

/**
 * A wooden spool wound with thread.
 * @param {Keep} keep
 * @param {Palette} p
 * @param {Color} thread
 */
export function spool(keep, p, thread) {
  const wood = keep(new MeshStandardMaterial({ color: blend(p.earth, p.ground, 0.45), roughness: 0.6 }));
  const prof = [
    [0.0, -0.62], [0.52, -0.62], [0.56, -0.58], [0.56, -0.5], [0.3, -0.47], [0.27, -0.45],
    [0.27, 0.45], [0.3, 0.47], [0.56, 0.5], [0.56, 0.58], [0.52, 0.62], [0.0, 0.62],
  ].map(([x, y]) => new Vector2(x, y));
  const g = new Group();
  g.add(new Mesh(keep(new LatheGeometry(prof, 64)), wood));
  const tex = windingTexture(keep);
  const wound = keep(new MeshStandardMaterial({ color: thread, map: tex, bumpMap: tex, bumpScale: 1.5, roughness: 0.7 }));
  g.add(new Mesh(keep(new CylinderGeometry(0.46, 0.46, 0.9, 64, 1, true)), wound));
  // a loose end of thread trailing off the spool
  const end = new CatmullRomCurve3([
    new Vector3(0.46, 0.2, 0), new Vector3(0.7, 0.1, 0.2), new Vector3(1.0, -0.3, 0.1), new Vector3(1.25, -0.5, -0.2),
  ]);
  g.add(new Mesh(keep(new TubeGeometry(end, 40, 0.012, 6)), keep(new MeshStandardMaterial({ color: thread, roughness: 0.6 }))));
  return g;
}

/**
 * A wire coat hanger.
 * @param {Keep} keep
 * @param {Palette} p
 */
export function hanger(keep, p) {
  const pts = [];
  // hook
  for (let a = Math.PI * 1.1; a >= -0.15 * Math.PI; a -= 0.08) pts.push(new Vector3(0.16 * Math.cos(a), 1.05 + 0.16 * Math.sin(a), 0));
  pts.push(new Vector3(0.13, 0.85, 0), new Vector3(0, 0.72, 0), new Vector3(-0.25, 0.6, 0));
  pts.push(new Vector3(-1.2, 0.08, 0), new Vector3(-1.28, 0.0, 0), new Vector3(-1.2, -0.06, 0));
  pts.push(new Vector3(0, -0.06, 0), new Vector3(1.2, -0.06, 0), new Vector3(1.28, 0.0, 0), new Vector3(1.2, 0.08, 0));
  pts.push(new Vector3(0.25, 0.6, 0), new Vector3(0.02, 0.7, 0));
  const curve = new CatmullRomCurve3(pts, false, "catmullrom", 0.1);
  return new Mesh(keep(new TubeGeometry(curve, 260, 0.028, 10)), metal(keep, p));
}

/**
 * A dressmaker's pin.
 * @param {Keep} keep
 * @param {Palette} p
 * @param {Color} head
 */
export function pin(keep, p, head) {
  const g = new Group();
  const shaft = new Mesh(keep(new CylinderGeometry(0.012, 0.004, 1.1, 10)), metal(keep, p));
  shaft.position.y = -0.55;
  g.add(shaft);
  g.add(new Mesh(keep(new SphereGeometry(0.09, 32, 16)), keep(new MeshPhysicalMaterial({ color: head, roughness: 0.2, clearcoat: 1 }))));
  return g;
}

/**
 * A sewing needle, pointing along +y, its eye at the origin.
 * @param {Keep} keep
 * @param {Palette} p
 */
export function needle(keep, p) {
  const m = metal(keep, p);
  const g = new Group();
  const body = new Mesh(keep(new CylinderGeometry(0.028, 0.002, 1.5, 16)), m);
  body.position.y = 0.85;
  g.add(body);
  const eye = new Mesh(keep(new TorusGeometry(0.05, 0.016, 8, 24)), m);
  eye.scale.set(0.6, 1.4, 1);
  eye.position.y = 0.02;
  g.add(eye);
  return g;
}

/**
 * A cloth measuring tape: a twisted ribbon with cm ticks.
 * @param {Keep} keep
 * @param {Palette} p
 * @param {number} [seed]
 */
export function tape(keep, p, seed = 1) {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 64;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
  g.fillStyle = `#${blend(p.ground, p.earth, 0.08).getHexString()}`;
  g.fillRect(0, 0, 2048, 64);
  g.fillStyle = `#${p.ink.getHexString()}`;
  g.font = "bold 18px ui-monospace, monospace";
  for (let i = 0; i <= 160; i++) {
    const x = i * 12.8;
    const big = i % 10 === 0;
    g.fillRect(x, 0, 1.5, big ? 22 : i % 5 === 0 ? 15 : 9);
    if (big && i) g.fillText(String(i / 10 + seed * 10), x + 3, 44);
  }
  const tex = keep(new CanvasTexture(c));
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;

  // ribbon along a lazy S-curve, twisting once
  const curve = new CatmullRomCurve3([
    new Vector3(-2.2, 0.4, -0.2), new Vector3(-1.1, -0.3, 0.4), new Vector3(0, 0.25, 0), new Vector3(1.1, -0.35, -0.4), new Vector3(2.2, 0.2, 0.1),
  ]);
  const N = 240;
  const w = 0.16;
  const pos = new Float32Array((N + 1) * 2 * 3);
  const uv = new Float32Array((N + 1) * 2 * 2);
  const idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const pt = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const twist = Math.PI * 1.2 * t + seed;
    const side = new Vector3(0, Math.cos(twist), Math.sin(twist)).cross(tan).normalize().multiplyScalar(w / 2);
    pos.set([pt.x + side.x, pt.y + side.y, pt.z + side.z, pt.x - side.x, pt.y - side.y, pt.z - side.z], i * 6);
    uv.set([t, 1, t, 0], i * 4);
    if (i < N) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = keep(new BufferGeometry());
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setAttribute("uv", new BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new Mesh(geo, keep(new MeshStandardMaterial({ map: tex, roughness: 0.75, side: DoubleSide })));
}

/**
 * Silk: a cloth sheet whose surface moves in slow waves (call `wave`).
 * @param {Keep} keep
 * @param {Palette} p
 * @param {{ w: number, h: number, segX: number, segY: number }} o
 */
export function silk(keep, p, { w, h, segX, segY }) {
  const geo = keep(new PlaneGeometry(w, h, segX, segY));
  const base = Float32Array.from(geo.attributes.position.array);
  const mat = keep(
    new MeshPhysicalMaterial({
      color: blend(p.earth, p.ink, 0.12),
      roughness: 0.5,
      sheen: 1,
      sheenRoughness: 0.3,
      sheenColor: blend(p.earth, p.ground, 0.65),
      side: DoubleSide,
    }),
  );
  const mesh = new Mesh(geo, mat);
  const posAttr = geo.attributes.position;
  return {
    mesh,
    /**
     * @param {number} t seconds
     * @param {{ x: number, y: number }} pointer −1…1
     */
    wave(t, pointer) {
      const a = /** @type {Float32Array} */ (posAttr.array);
      for (let i = 0; i < a.length; i += 3) {
        const x = base[i];
        const y = base[i + 1];
        const u = x / w;
        const v = y / h;
        const z =
          0.42 * Math.sin(u * 5.2 + t * 0.55) * Math.cos(v * 3.1 + t * 0.35) +
          0.22 * Math.sin((u + v) * 9 - t * 0.9) +
          0.1 * Math.sin(u * 17 + v * 6 + t * 1.4) +
          0.35 * Math.exp(-((u - pointer.x * 0.5) ** 2 + (v - pointer.y * 0.5) ** 2) * 9) * Math.sin(t * 2.1);
        a[i] = x + 0.08 * Math.sin(v * 6 + t * 0.6);
        a[i + 2] = z * (0.6 + 0.4 * (u + 0.5));
      }
      posAttr.needsUpdate = true;
      geo.computeVertexNormals();
    },
  };
}
