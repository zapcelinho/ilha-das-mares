// Stylized low-poly geometry toolkit: faceted, jittered, vertex-painted shapes (no photographic textures).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, range, type Rng } from '../core/math';

export type Painter = (center: THREE.Vector3, normal: THREE.Vector3, index: number) => THREE.ColorRepresentation | THREE.Color;

/** Make non-indexed, jitter positions consistently (shared corners move together), flat normals. */
export function facet(geo: THREE.BufferGeometry, seed = 1, jitter = 0): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (jitter > 0) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    const cache = new Map<string, [number, number, number]>();
    const r = rng(seed);
    for (let i = 0; i < pos.count; i++) {
      const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
      let off = cache.get(key);
      if (!off) { off = [range(r, -jitter, jitter), range(r, -jitter, jitter), range(r, -jitter, jitter)]; cache.set(key, off); }
      pos.setXYZ(i, pos.getX(i) + off[0], pos.getY(i) + off[1], pos.getZ(i) + off[2]);
    }
  }
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  return g;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _n = new THREE.Vector3(), _m = new THREE.Vector3(), _col = new THREE.Color();
/** Per-face vertex colors. */
export function paint(g: THREE.BufferGeometry, painter: Painter): THREE.BufferGeometry {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 3) {
    _a.fromBufferAttribute(pos, i); _b.fromBufferAttribute(pos, i + 1); _c.fromBufferAttribute(pos, i + 2);
    _m.copy(_a).add(_b).add(_c).multiplyScalar(1 / 3);
    _n.subVectors(_c, _b).cross(_a.clone().sub(_b)).normalize();
    const res = painter(_m, _n, i / 3);
    if (res instanceof THREE.Color) _col.copy(res); else _col.set(res);
    for (let k = 0; k < 3; k++) { colors[(i + k) * 3] = _col.r; colors[(i + k) * 3 + 1] = _col.g; colors[(i + k) * 3 + 2] = _col.b; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}
export const solid = (g: THREE.BufferGeometry, color: THREE.ColorRepresentation) => paint(g, () => color);

export function merge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clean = geos.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') n.deleteAttribute(k);
    if (!n.attributes.color) solid(n, 0xffffff);
    if (!n.attributes.normal) n.computeVertexNormals();
    return n;
  });
  const m = mergeGeometries(clean, false);
  if (!m) throw new Error('merge failed');
  return m;
}
export const tf = (g: THREE.BufferGeometry, p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0], s: [number, number, number] | number = 1) => {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...p),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
  );
  g.applyMatrix4(m);
  return g;
};

const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

// ---------- palette ----------
export const COL = {
  rock: new THREE.Color(0xb5abab), rockDark: new THREE.Color(0x978d98), rockLight: new THREE.Color(0xd0c6c0),
  moss: new THREE.Color(0x7aa860), mossDark: new THREE.Color(0x5d8c52),
  bark: new THREE.Color(0x8b5a3c), barkDark: new THREE.Color(0x6e4630),
  leaf: new THREE.Color(0x7fb35a), leafLight: new THREE.Color(0xa6cc6a), leafDark: new THREE.Color(0x4f8650),
  coral: new THREE.Color(0xf2665a), rose: new THREE.Color(0xe68c9b), sand: new THREE.Color(0xfbe3c4),
  wood: new THREE.Color(0xc98a52), woodDark: new THREE.Color(0x9a6338), rope: new THREE.Color(0xe8d3a0),
  cyan: new THREE.Color(0x5ff2e8),
};

export function rockGeo(seed: number, size = 1, moss = 0.6, base = COL.rock): THREE.BufferGeometry {
  const r = rng(seed);
  const g = facet(new THREE.IcosahedronGeometry(1, 1), seed, 0.22);
  g.scale(size * range(r, 0.9, 1.3), size * range(r, 0.55, 0.85), size * range(r, 0.85, 1.2));
  g.translate(0, size * 0.35, 0);
  g.computeVertexNormals();
  return paint(g, (c, n) => {
    const h = hash(c.x, c.y, c.z);
    const col = base.clone().lerp(h > 0.5 ? COL.rockLight : COL.rockDark, Math.abs(h - 0.5));
    if (n.y > 0.55 && hash(c.x * 3, c.z * 3, seed) < moss) col.lerp(h > 0.5 ? COL.moss : COL.mossDark, 0.85);
    return col;
  });
}

export function oreGeo(seed: number, vein: THREE.Color, size = 1): THREE.BufferGeometry {
  const g = rockGeo(seed, size, 0.2, COL.rockDark);
  const r = rng(seed + 5);
  return paint(g, (c, n) => {
    const base = COL.rockDark.clone().lerp(COL.rock, hash(c.x, c.y, c.z) * 0.6);
    return r() < 0.32 && n.y > -0.2 ? vein.clone().offsetHSL(0, 0, (hash(c.z, c.x, 1) - 0.5) * 0.1) : base;
  });
}

export type TreeKind = 'round' | 'umbrella' | 'tall';

/**
 * Canopy made of many faceted leaf lobes arranged on an ellipsoid shell.
 * Painted per lobe: hue variation, light tops, and a baked ambient occlusion term
 * (faces pointing into the crown or downwards are darker) so the volume reads clearly.
 */
export function canopyGeo(seed: number, light: THREE.Color = COL.leafLight, mid: THREE.Color = COL.leaf, dark: THREE.Color = COL.leafDark, kind: TreeKind = 'round'): THREE.BufferGeometry {
  const r = rng(seed);
  const shape = kind === 'umbrella' ? { rx: 3.0, ry: 0.85, rz: 2.8, n: 11, s: [1.0, 1.5] } : kind === 'tall' ? { rx: 1.5, ry: 2.6, rz: 1.5, n: 9, s: [0.9, 1.3] } : { rx: 2.1, ry: 1.55, rz: 2.0, n: 10, s: [1.0, 1.6] };
  const parts: THREE.BufferGeometry[] = [];
  const center = new THREE.Vector3(0, shape.ry * 0.6, 0);
  const tmpC = new THREE.Color();
  // core lobe fills the inside so no gaps show between outer lobes
  const lobes: { p: THREE.Vector3; s: number }[] = [{ p: center.clone(), s: Math.min(shape.rx, shape.ry) * 1.05 }];
  for (let i = 0; i < shape.n; i++) {
    // fibonacci-ish distribution on the upper 75% of the shell
    const u = (i + 0.5) / shape.n;
    const phi = Math.acos(1 - u * 1.55);
    const th = i * 2.399963 + r() * 0.6;
    const p = new THREE.Vector3(Math.sin(phi) * Math.cos(th) * shape.rx, Math.cos(phi) * shape.ry, Math.sin(phi) * Math.sin(th) * shape.rz).multiplyScalar(range(r, 0.72, 0.9)).add(center);
    lobes.push({ p, s: range(r, shape.s[0], shape.s[1]) });
  }
  lobes.forEach((lb, i) => {
    const g = facet(new THREE.IcosahedronGeometry(lb.s, 1), seed * 7 + i, lb.s * 0.1);
    g.scale(1, kind === 'umbrella' ? 0.62 : 0.82, 1);
    g.translate(lb.p.x, lb.p.y, lb.p.z);
    const hue = (r() - 0.5) * 0.045, lit = (r() - 0.5) * 0.08;
    paint(g, (c, n) => {
      const out = c.clone().sub(center).normalize();
      const ao = THREE.MathUtils.clamp(n.dot(out) * 0.5 + 0.5, 0, 1) * 0.6 + THREE.MathUtils.clamp((c.y - center.y) / (shape.ry * 1.2) + 0.5, 0, 1) * 0.4;
      tmpC.copy(dark).lerp(mid, THREE.MathUtils.clamp(ao * 1.35, 0, 1));
      tmpC.lerp(light, THREE.MathUtils.clamp((n.y - 0.3) * 1.1, 0, 0.85) * ao);
      return tmpC.clone().offsetHSL(hue + (hash(c.x, c.y, c.z) - 0.5) * 0.015, 0.02, lit + (hash(c.z, c.x, c.y) - 0.5) * 0.04);
    });
    parts.push(g);
  });
  return merge(parts);
}

export function trunkGeo(seed: number, height = 4, radius = 0.32, branches = 3): THREE.BufferGeometry {
  const r = rng(seed);
  const g = new THREE.CylinderGeometry(radius * 0.65, radius, height, 7, 4);
  g.translate(0, height / 2, 0);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const bend = range(r, -0.4, 0.4), bend2 = range(r, -0.4, 0.4);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), k = y / height;
    pos.setX(i, pos.getX(i) + Math.sin(k * 2.2) * bend);
    pos.setZ(i, pos.getZ(i) + Math.sin(k * 1.8) * bend2);
    if (k < 0.05) { pos.setX(i, pos.getX(i) * 1.35); pos.setZ(i, pos.getZ(i) * 1.35); }
  }
  const parts = [facet(g, seed, 0.03)];
  // a few limbs reaching into the crown (seen from below)
  const topX = Math.sin(2.2) * bend, topZ = Math.sin(1.8) * bend2;
  for (let b = 0; b < branches; b++) {
    const len = range(r, 1.1, 1.8);
    const br = facet(new THREE.CylinderGeometry(radius * 0.22, radius * 0.4, len, 5));
    br.translate(0, len / 2, 0);
    br.rotateZ(range(r, 0.6, 1.0));
    br.rotateY((b / branches) * Math.PI * 2 + r());
    br.translate(topX * 0.8, height * range(r, 0.72, 0.9), topZ * 0.8);
    parts.push(br);
  }
  return paint(merge(parts), (c) => COL.bark.clone().lerp(COL.barkDark, hash(c.x, c.y * 2, c.z)));
}

export function treeGeo(seed: number, red = false, kind: TreeKind = 'round') {
  const r = rng(seed);
  const h = kind === 'umbrella' ? range(r, 4.8, 6.0) : kind === 'tall' ? range(r, 4.2, 5.4) : range(r, 3.6, 5.0);
  const trunk = trunkGeo(seed, h, range(r, 0.28, 0.4), kind === 'tall' ? 2 : 3);
  const canopy = red
    ? canopyGeo(seed, new THREE.Color(0xff9a80), COL.coral, new THREE.Color(0xb8404a), 'round')
    : kind === 'umbrella'
      ? canopyGeo(seed, new THREE.Color(0xb8d070), new THREE.Color(0x86b25a), new THREE.Color(0x4a7a48), kind)
      : kind === 'tall'
        ? canopyGeo(seed, new THREE.Color(0x98c868), new THREE.Color(0x5f9a58), new THREE.Color(0x3d6b47), kind)
        : canopyGeo(seed, COL.leafLight, COL.leaf, COL.leafDark, kind);
  canopy.translate(0, h - (kind === 'umbrella' ? 0.4 : 0.6), 0);
  return { trunk, canopy, height: h + (kind === 'tall' ? 3 : 2) };
}

export function palmGeo(seed: number) {
  const r = rng(seed);
  const h = range(r, 4.5, 6.5);
  const lean = range(r, 0.4, 1.2);
  const segs = 7;
  const parts: THREE.BufferGeometry[] = [];
  let top = new THREE.Vector3();
  for (let i = 0; i < segs; i++) {
    const k0 = i / segs, k1 = (i + 1) / segs;
    const y0 = k0 * h, y1 = k1 * h;
    const x0 = lean * k0 * k0 * 1.6, x1 = lean * k1 * k1 * 1.6;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const g = new THREE.CylinderGeometry(0.17 - k1 * 0.05, 0.2 - k0 * 0.05, len * 1.02, 6, 1);
    g.rotateZ(-Math.atan2(x1 - x0, y1 - y0));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
    parts.push(solid(facet(g), i % 2 ? COL.bark : new THREE.Color(0xa27450)));
    top = new THREE.Vector3(x1, y1, 0);
  }
  const trunk = merge(parts);
  // fronds
  const fronds: THREE.BufferGeometry[] = [];
  const nF = 7;
  for (let i = 0; i < nF; i++) {
    const a = (i / nF) * Math.PI * 2 + r() * 0.3;
    const len = range(r, 2.4, 3.2);
    const shape: number[] = [];
    const steps = 5;
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps, t1 = (s + 1) / steps;
      const w0 = Math.sin(Math.PI * Math.min(1, t0 * 1.2 + 0.08)) * 0.55, w1 = Math.sin(Math.PI * Math.min(1, t1 * 1.2 + 0.08)) * 0.55;
      const y0 = -t0 * t0 * 1.4 + t0 * 0.5, y1 = -t1 * t1 * 1.4 + t1 * 0.5;
      const x0 = t0 * len, x1 = t1 * len;
      // two quads (left/right of spine) with a crease
      shape.push(x0, y0, 0, x1, y1, 0, x0, y0 - 0.12, w0, x1, y1, 0, x1, y1 - 0.12, w1, x0, y0 - 0.12, w0);
      shape.push(x0, y0, 0, x0, y0 - 0.12, -w0, x1, y1, 0, x1, y1, 0, x0, y0 - 0.12, -w0, x1, y1 - 0.12, -w1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(shape, 3));
    g.rotateY(a);
    g.translate(top.x, top.y, top.z);
    g.computeVertexNormals();
    paint(g, (_c, n) => COL.leaf.clone().lerp(COL.leafLight, Math.max(0, n.y) * 0.7).lerp(COL.leafDark, Math.max(0, -n.y) * 0.6));
    fronds.push(g);
  }
  // coconuts
  for (let i = 0; i < 3; i++) {
    const g = solid(facet(new THREE.IcosahedronGeometry(0.16, 0)), 0x7a5a3a);
    g.translate(top.x + Math.cos(i * 2.1) * 0.22, top.y - 0.2, Math.sin(i * 2.1) * 0.22);
    parts.length = 0;
    fronds.push(g);
  }
  const leaves = merge(fronds);
  return { trunk, leaves, height: h };
}

export function bushGeo(seed: number) {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const n = 3 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const s = range(r, 0.45, 0.7);
    const g = facet(new THREE.IcosahedronGeometry(s, 0), seed + i, 0.06);
    g.translate(range(r, -0.5, 0.5), s * 0.8, range(r, -0.5, 0.5));
    parts.push(g);
  }
  const bush = paint(merge(parts), (_c, n) => COL.leafDark.clone().lerp(COL.leaf, n.y * 0.5 + 0.4));
  const berries: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, rad = range(r, 0.45, 0.75);
    const g = solid(new THREE.IcosahedronGeometry(0.085, 0), i % 3 ? 0xd8344a : 0xf2665a);
    g.translate(Math.cos(a) * rad, range(r, 0.5, 1.15), Math.sin(a) * rad);
    berries.push(g);
  }
  return { bush, berries: merge(berries) };
}

export function bladesGeo(seed: number, count: number, height: number, spread: number, c1: THREE.ColorRepresentation, c2: THREE.ColorRepresentation): THREE.BufferGeometry {
  const r = rng(seed);
  const pos: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2, d = r() * spread;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const h = height * range(r, 0.6, 1.2), w = range(r, 0.05, 0.09);
    const ba = r() * Math.PI;
    const dx = Math.cos(ba) * w, dz = Math.sin(ba) * w;
    const lean = range(r, -0.25, 0.25) * h;
    pos.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + lean, h, z + lean * 0.5);
    pos.push(x + dx, 0, z + dz, x - dx, 0, z - dz, x + lean, h, z + lean * 0.5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const a = new THREE.Color(c1), b = new THREE.Color(c2);
  // colour by height: darker base, lighter tips — set per vertex
  const colors: number[] = [];
  for (let i = 0; i < pos.length; i += 3) {
    const t = Math.min(1, pos[i + 1] / height);
    const c = a.clone().lerp(b, t);
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // normals pointing up so blades light like the ground below
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
  return g;
}

export function flowerGeo(seed: number, petal: THREE.ColorRepresentation): THREE.BufferGeometry {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const x = range(r, -0.3, 0.3), z = range(r, -0.3, 0.3), h = range(r, 0.25, 0.45);
    parts.push(tf(solid(new THREE.CylinderGeometry(0.012, 0.012, h, 3), 0x5f9a55), [x, h / 2, z]));
    const p = solid(facet(new THREE.IcosahedronGeometry(0.07, 0)), petal);
    p.scale(1.3, 0.55, 1.3);
    p.translate(x, h, z);
    parts.push(p);
    parts.push(tf(solid(new THREE.IcosahedronGeometry(0.03, 0), 0xffe08a), [x, h + 0.035, z]));
  }
  return merge(parts);
}

export function driftwoodGeo(seed: number): THREE.BufferGeometry {
  const r = rng(seed);
  const len = range(r, 1.4, 2.2);
  const g = new THREE.CylinderGeometry(0.1, 0.14, len, 6, 3);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + Math.sin(pos.getY(i) * 2) * 0.08);
  g.rotateZ(Math.PI / 2);
  g.translate(0, 0.1, 0);
  const f = facet(g, seed, 0.02);
  const branch = tf(facet(new THREE.CylinderGeometry(0.04, 0.07, 0.6, 5)), [0.2, 0.25, 0.1], [0.3, 0, -0.9]);
  return paint(merge([f, branch]), (c) => new THREE.Color(0xd8c3a4).lerp(new THREE.Color(0xb39a7c), hash(c.x, c.y, c.z)));
}

export function shellGeo(seed: number): THREE.BufferGeometry {
  const r = rng(seed);
  const g = new THREE.SphereGeometry(0.14, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(1, 0.45, 1.1);
  const f = facet(g, seed, 0.004);
  const base = r() > 0.5 ? new THREE.Color(0xf8e6d6) : new THREE.Color(0xf4b6a6);
  return paint(f, (_c, _n, i) => base.clone().offsetHSL(0, 0, i % 2 ? -0.06 : 0.03));
}

export function crystalGeo(seed: number, count = 3, scale = 1): THREE.BufferGeometry {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const h = range(r, 0.45, 0.9) * scale * (i === 0 ? 1.4 : 1);
    const g = facet(new THREE.OctahedronGeometry(0.16 * scale, 0));
    g.scale(1, h / (0.16 * scale), 1);
    g.rotateZ(i === 0 ? 0 : range(r, -0.6, 0.6));
    g.rotateX(i === 0 ? 0 : range(r, -0.5, 0.5));
    g.translate(range(r, -0.15, 0.15) * scale * (i ? 1 : 0), h * 0.6, range(r, -0.15, 0.15) * scale * (i ? 1 : 0));
    parts.push(g);
  }
  return paint(merge(parts), (_c, n) => COL.cyan.clone().lerp(new THREE.Color(0xd8fffb), Math.max(0, n.y) * 0.5));
}

/** Ruin block: a jittered box whose top faces carry moss. */
export function blockGeo(seed: number, w: number, h: number, d: number, moss = 0.7, jitter = 0.05): THREE.BufferGeometry {
  const g = facet(new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w / 1.2)), 1, Math.max(1, Math.round(d / 1.2))), seed, jitter);
  return paint(g, (c, n) => {
    const hsh = hash(c.x + seed, c.y, c.z);
    const col = new THREE.Color(0xb7a99c).lerp(hsh > 0.5 ? new THREE.Color(0xc8bcae) : new THREE.Color(0x9c8f8a), Math.abs(hsh - 0.5) * 1.4);
    if (n.y > 0.6 && hash(c.x * 2.1, c.z * 1.7, seed) < moss) col.copy(hsh > 0.4 ? COL.moss : COL.mossDark);
    else if (n.y > -0.2 && n.y < 0.5 && c.y > h * 0.2 && hash(c.z, c.x, seed + 3) < moss * 0.35) col.lerp(COL.moss, 0.7);
    return col;
  });
}

export function rngFor(seed: number): Rng { return rng(seed); }

/**
 * Draw-call reduction: inside every node, merge sibling leaf meshes that share a material
 * (transforms baked). Meshes in `keep` (animated individually) are left untouched.
 */
export function mergeStaticChildren(root: THREE.Object3D, keep: Set<THREE.Object3D> = new Set()) {
  const nodes: THREE.Object3D[] = [];
  root.traverse((n) => nodes.push(n));
  for (const node of nodes) {
    const byMat = new Map<THREE.Material, THREE.Mesh[]>();
    for (const c of node.children) {
      const m = c as THREE.Mesh;
      if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || m.children.length || keep.has(m) || Array.isArray(m.material)) continue;
      const mat = m.material as THREE.Material;
      if ((mat as THREE.MeshStandardMaterial).map) continue;
      if (!byMat.has(mat)) byMat.set(mat, []);
      byMat.get(mat)!.push(m);
    }
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const hasColor = list.every((m) => !!m.geometry.attributes.color);
      const geos = list.map((m) => {
        m.updateMatrix();
        let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        g.applyMatrix4(m.matrix);
        for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(hasColor && k === 'color')) g.deleteAttribute(k);
        if (!g.attributes.normal) g.computeVertexNormals();
        return g;
      });
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = list.some((m) => m.castShadow);
      mesh.receiveShadow = list.some((m) => m.receiveShadow);
      for (const m of list) node.remove(m);
      node.add(mesh);
    }
  }
}
