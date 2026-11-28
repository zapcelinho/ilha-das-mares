import * as THREE from 'three';
import { range, rng } from '../core/math';
import { COL, blockGeo, crystalGeo, facet, merge, paint, rockGeo, solid, tf } from '../render/geo';
import { bakeProp, type PropName } from '../render/assets';
import { MAT, std } from '../render/materials';
import type { CollisionWorld } from './collision';
import { POI } from './layout';
import { heightAt } from './terrain';

// ---------- carved symbol textures (spiral, concentric circles, sun) ----------
function symbolTexture(kind: 'sol' | 'espiral' | 'circulos', emissive = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  if (!emissive) {
    g.fillStyle = '#b9ab9e'; g.fillRect(0, 0, 256, 256);
    // painted stone blotches
    for (let i = 0; i < 40; i++) {
      g.fillStyle = i % 2 ? 'rgba(160,145,150,0.35)' : 'rgba(205,195,180,0.35)';
      g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 10 + Math.random() * 30, 0, 7); g.fill();
    }
  } else { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); }
  const stroke = (w: number) => {
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (!emissive) {
      g.strokeStyle = '#7d6f78'; g.lineWidth = w + 6; g.stroke();
      g.strokeStyle = '#d9cdbd'; g.lineWidth = Math.max(2, w - 8); g.stroke();
    } else { g.strokeStyle = '#fff'; g.lineWidth = w; g.stroke(); }
  };
  g.translate(128, 128);
  if (kind === 'sol') {
    g.beginPath(); g.arc(0, 0, 42, 0, Math.PI * 2); stroke(12);
    g.beginPath(); g.arc(0, 0, 16, 0, Math.PI * 2); stroke(10);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath(); g.moveTo(Math.cos(a) * 60, Math.sin(a) * 60); g.lineTo(Math.cos(a) * (i % 2 ? 92 : 108), Math.sin(a) * (i % 2 ? 92 : 108)); stroke(11);
    }
  } else if (kind === 'espiral') {
    g.beginPath();
    for (let t = 0; t < 1; t += 0.005) {
      const a = t * Math.PI * 6.5, r = 6 + t * 92;
      if (t === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    stroke(12);
  } else {
    for (const r of [20, 48, 78, 104]) { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); stroke(10); }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = emissive ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function symbolPlate(kind: 'sol' | 'espiral' | 'circulos', size: number, glowColor = 0x5ff2e8): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    map: symbolTexture(kind), emissiveMap: symbolTexture(kind, true), emissive: glowColor, emissiveIntensity: 0,
    roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  m.receiveShadow = true;
  return m;
}

export interface Structures {
  group: THREE.Group;
  door: { slabL: THREE.Mesh; slabR: THREE.Mesh; symbol: THREE.Mesh; collider: ReturnType<CollisionWorld['addBox']>; pos: THREE.Vector3; light: THREE.PointLight; sockets: THREE.Mesh[]; inner: THREE.Mesh };
  fragments: { id: number; mesh: THREE.Object3D; light: THREE.PointLight; pos: THREE.Vector3; name: string }[];
  chest: { lid: THREE.Object3D; pos: THREE.Vector3; group: THREE.Group };
  campfire: { pos: THREE.Vector3; light: THREE.PointLight; flames: THREE.Mesh[]; ember: THREE.Mesh };
  lantern: { light: THREE.PointLight; glass: THREE.Mesh };
  boat: THREE.Object3D;
  /** extra boats that bob on the tide (sailboat moored off the pier) */
  boats: THREE.Object3D[];
  waterfall: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; base: THREE.Vector3 } | null;
  pondLevel: number;
  symbolPlates: THREE.Mesh[];
  sign: THREE.Vector3;
}

export function buildStructures(collision: CollisionWorld): Structures {
  const group = new THREE.Group();
  group.name = 'structures';
  const r = rng(321);
  const staticParts: THREE.BufferGeometry[] = [];
  const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => {
    tf(g, [x, y, z], [rx, ry, rz]);
    staticParts.push(g);
    return g;
  };
  let seed = 1;
  const block = (w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, moss = 0.7, walk = true) => {
    put(blockGeo(seed++, w, h, d, moss), x, y + h / 2, z, ry);
    collision.addBox(x, z, w / 2, d / 2, ry, y - 3, y + h, { walkable: walk, tag: 'ruin' });
  };
  const column = (x: number, z: number, h: number, broken = true, radius = 0.55) => {
    const base = heightAt(x, z) - 0.2;
    let y = base;
    const drums = Math.max(1, Math.round(h / 1.1));
    for (let i = 0; i < drums; i++) {
      const dh = h / drums;
      const g = facet(new THREE.CylinderGeometry(radius * 0.92, radius, dh * 0.96, 8, 1), seed++, 0.03);
      paint(g, (c, n) => {
        const hh = Math.abs(Math.sin(c.x * 12 + c.y * 7 + c.z * 5));
        const col = new THREE.Color(0xb7a99c).lerp(new THREE.Color(0x9c8f8a), hh * 0.6);
        if ((n.y > 0.6 || (i === drums - 1 && hh > 0.6)) && hh > 0.25) col.copy(COL.moss);
        return col;
      });
      put(g, x + range(r, -0.04, 0.04), y + dh / 2, z, range(r, 0, 1), range(r, -0.03, 0.03), range(r, -0.03, 0.03));
      y += dh;
    }
    // capital
    if (!broken) put(blockGeo(seed++, radius * 2.6, 0.35, radius * 2.6, 0.8), x, y + 0.17, z);
    collision.addCircle(x, z, radius, base - 2, y + (broken ? 0 : 0.35), { walkable: true, tag: 'ruin' });
    return y;
  };
  const arch = (x: number, z: number, ry: number, span = 4, h = 3.6) => {
    const base = heightAt(x, z) - 0.2;
    const ax = Math.cos(ry), az = -Math.sin(ry);
    for (const s of [-1, 1]) {
      const px = x + ax * s * span / 2, pz = z + az * s * span / 2;
      for (let i = 0; i < 3; i++) put(blockGeo(seed++, 0.9, h / 3, 0.9, 0.5), px, base + h / 6 + i * h / 3, pz, ry + range(r, -0.05, 0.05));
      collision.addBox(px, pz, 0.45, 0.45, ry, base - 2, base + h, { tag: 'ruin' });
    }
    // voussoirs
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (i + 0.5) / n;
      const rx = Math.cos(a) * span / 2, ry2 = Math.sin(a) * span / 2;
      const g = blockGeo(seed++, 0.62, 0.8, 0.85, 0.6);
      tf(g, [0, 0, 0], [0, 0, a - Math.PI / 2]);
      put(g, x + ax * rx, base + h + ry2 * 0.75, z + az * rx, ry);
    }
  };

  // ===== Sun temple facade (faces west towards the plaza) =====
  const [dx, dz] = POI.sunDoor;
  const doorBase = 0.05;
  // platform + steps down to the plaza
  block(5, 1.05, 9, dx - 2.5, doorBase - 1.0, dz, 0, 0.5);
  for (let i = 0; i < 3; i++) block(1.0, 0.35, 7, dx - 5.5 - i * 1.0, doorBase - 0.35 * (i + 1) - 0.0, dz, 0, 0.3);
  // facade wall blocks
  const wallX = dx + 0.6;
  for (let row = 0; row < 6; row++) {
    for (let col = -5; col <= 5; col++) {
      const z = dz + col * 1.6 + (row % 2) * 0.8;
      if (Math.abs(z - dz) < 2.1 && row < 4) continue; // door opening
      if (Math.abs(col) === 5 && row > 3) continue;
      if (row === 5 && r() < 0.35) continue; // weathered top
      put(blockGeo(seed++, 1.5, 1.1, 1.55, row > 3 ? 0.8 : 0.4), wallX, doorBase - 0.5 + row * 1.1 + 0.55, z, range(r, -0.02, 0.02));
    }
  }
  collision.addBox(wallX, dz - 5.6, 0.75, 3.4, 0, -3, 7, { tag: 'ruin', walkable: false });
  collision.addBox(wallX, dz + 5.6, 0.75, 3.4, 0, -3, 7, { tag: 'ruin', walkable: false });
  // lintel arch over the door
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (i + 0.5) / 7;
    const g = blockGeo(seed++, 0.8, 0.7, 0.9, 0.5);
    tf(g, [0, 0, 0], [a - Math.PI / 2, 0, 0]);
    put(g, wallX - 0.1, doorBase + 4.0 + Math.sin(a) * 1.3, dz + Math.cos(a) * 2.2);
  }
  // flanking pillars
  for (const s of [-1, 1]) {
    const pz = dz + s * 3.2;
    for (let i = 0; i < 5; i++) put(blockGeo(seed++, 1.0, 1.15, 1.0, 0.4), wallX - 0.9, doorBase - 0.4 + i * 1.15 + 0.58, pz);
    put(blockGeo(seed++, 1.4, 0.4, 1.4, 0.9), wallX - 0.9, doorBase + 5.4, pz);
    collision.addBox(wallX - 0.9, pz, 0.5, 0.5, 0, -3, 6, { tag: 'ruin', walkable: false });
  }
  // the sealed door: two slabs with the sun symbol across them
  const doorMat = new THREE.MeshStandardMaterial({ color: 0xc2b2a2, roughness: 0.95, flatShading: true });
  const slabL = new THREE.Mesh(facet(new THREE.BoxGeometry(0.45, 4.1, 1.9), 5, 0.02), doorMat);
  const slabR = new THREE.Mesh(facet(new THREE.BoxGeometry(0.45, 4.1, 1.9), 6, 0.02), doorMat);
  slabL.position.set(wallX + 0.1, doorBase + 2.05, dz - 0.95);
  slabR.position.set(wallX + 0.1, doorBase + 2.05, dz + 0.95);
  for (const s of [slabL, slabR]) { s.castShadow = s.receiveShadow = true; group.add(s); }
  const symbol = symbolPlate('sol', 3.4, 0xffc46a);
  symbol.position.set(wallX - 0.13, doorBase + 2.2, dz);
  symbol.rotation.y = -Math.PI / 2;
  group.add(symbol);
  const doorCollider = collision.addBox(wallX + 0.1, dz, 0.4, 2.1, 0, -2, 5, { walkable: false, tag: 'door' });
  const doorInner = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 4.0), new THREE.MeshBasicMaterial({ color: 0x5ff2e8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  doorInner.position.set(wallX + 0.45, doorBase + 2.0, dz);
  doorInner.rotation.y = -Math.PI / 2;
  group.add(doorInner);
  const doorLight = new THREE.PointLight(0xffc46a, 0, 16, 1.6);
  doorLight.position.set(wallX - 2, doorBase + 2.5, dz);
  group.add(doorLight);
  // three sockets for fragments at the door base
  const sockets: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const sk = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.22, 0.28, 0.5, 6)), std(0x9c8f8a));
    sk.position.set(wallX - 2.0, doorBase + 0.25, dz + (i - 1) * 1.4);
    sk.castShadow = true;
    group.add(sk);
    sockets.push(sk);
    collision.addCircle(sk.position.x, sk.position.z, 0.28, -2, doorBase + 0.5, { walkable: true });
  }

  // ===== Ring ruin, arches, columns, causeway =====
  const [rcx, rcz] = POI.ringRuin;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (i === 4 || i === 9) continue; // collapsed
    const x = rcx + Math.cos(a) * 5.2, z = rcz + Math.sin(a) * 5.2;
    block(1.7, 0.7, 1.2, x, heightAt(x, z) - 0.25, z, -a + Math.PI / 2, 0.85);
  }
  // pedestal in the ring centre (fragment 1)
  block(1.3, 0.7, 1.3, rcx, heightAt(rcx, rcz) - 0.2, rcz, 0.4, 0.5);
  arch(90, 47, 0.5, 4.2, 3.4);
  arch(106, 36, 0.62, 4.4, 3.8);
  const columns: [number, number, number, boolean][] = [
    [96, 30, 2.6, true], [112, 46, 3.4, true], [118, 16, 4.8, false], [118, 36, 4.6, false], [126, 12, 3.2, true],
    [128, 40, 2.4, true], [140, 48, 3.0, true], [86, 30, 1.6, true], [102, 64, 2.2, true], [134, 60, 1.8, true],
  ];
  for (const [x, z, h, b] of columns) column(x, z, h, b);
  // causeway stones from the beach to the plaza
  const cw: [number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    cw.push([82 + (116 - 82) * t + Math.sin(t * 5) * 1.5, 60 + (28 - 60) * t]);
  }
  for (const [x, z] of cw) {
    if (r() < 0.12) continue;
    block(range(r, 1.6, 2.2), 0.4, range(r, 1.6, 2.2), x, heightAt(x, z) - 0.15, z, range(r, -0.3, 0.3), 0.6);
  }
  // deep pit altar + broken ring of pillars
  const [px, pz] = POI.deepPit;
  block(1.4, 0.9, 1.4, px, heightAt(px, pz) - 0.1, pz, 0.3, 0.6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    column(px + Math.cos(a) * 7.5, pz + Math.sin(a) * 7.5, range(r, 1.0, 2.6), true, 0.45);
  }
  // islet shrine with the concentric circles symbol + chest
  const [ix, iz] = POI.islet;
  const sx = ix - 6, sz = iz + 4;
  const sh = heightAt(sx, sz);
  block(2.6, 0.5, 2.6, sx, sh - 0.3, sz, 0.3, 0.6);
  for (const s of [-1, 1]) column(sx + s * 1.6, sz - 1.4, 2.4, false, 0.32);
  put(blockGeo(seed++, 4.0, 0.45, 1.0, 0.9), sx, sh + 2.6, sz - 1.4, 0);
  const circ = symbolPlate('circulos', 1.6);
  circ.position.set(sx, sh + 1.2, sz - 1.2);
  group.add(circ);
  collision.addBox(sx, sz - 1.4, 1.9, 0.3, 0, sh - 1, sh + 2.9, { walkable: false });

  // ===== Camp =====
  const [cx, cz] = POI.camp;
  const cy = heightAt(cx, cz);
  const camp = new THREE.Group();
  camp.position.set(cx, cy, cz);
  group.add(camp);
  // tent (lona)
  const tentGeo = new THREE.BufferGeometry();
  const tw = 1.7, th = 1.9, tl = 3.2;
  const tv = [-tw, 0, -tl / 2, 0, th, -tl / 2, 0, th, tl / 2, -tw, 0, -tl / 2, 0, th, tl / 2, -tw, 0, tl / 2,
    0, th, -tl / 2, tw, 0, -tl / 2, tw, 0, tl / 2, 0, th, -tl / 2, tw, 0, tl / 2, 0, th, tl / 2];
  tentGeo.setAttribute('position', new THREE.Float32BufferAttribute(tv, 3));
  tentGeo.computeVertexNormals();
  paint(tentGeo, (c) => new THREE.Color(0xf3e3c6).lerp(new THREE.Color(0xe2cfa8), Math.abs(c.z) / 2));
  const tent = new THREE.Mesh(tentGeo, MAT.cloth);
  tent.castShadow = tent.receiveShadow = true;
  tent.position.set(-4, 0, -3);
  tent.rotation.y = 0.5;
  camp.add(tent);
  const poleM = std(0x9a6338);
  for (const s of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.1, 5), poleM);
    pole.position.set(0, 1.0, s * 1.7);
    tent.add(pole);
  }
  collision.addBox(cx - 4, cz - 3, 1.7, 1.7, 0.5, cy - 1, cy + 1.9, { walkable: false, tag: 'tent' });
  // bedroll inside
  const bed = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.28, 0.28, 1.8, 7)), std(0xc8644a));
  bed.rotation.x = Math.PI / 2; bed.position.set(-0.3, 0.2, 0);
  tent.add(bed);
  // campfire ring
  const firePos = new THREE.Vector3(POI.campfire[0], heightAt(POI.campfire[0], POI.campfire[1]), POI.campfire[1]);
  const ring = new THREE.Group();
  ring.position.copy(firePos);
  group.add(ring);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const st = new THREE.Mesh(rockGeo(900 + i, 0.24, 0.1), MAT.painted);
    st.position.set(Math.cos(a) * 0.75, -0.05, Math.sin(a) * 0.75);
    st.castShadow = true;
    ring.add(st);
  }
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.08, 0.09, 0.9, 6)), std(i % 2 ? 0x6e4630 : 0x8b5a3c));
    log.rotation.set(0, (i / 4) * Math.PI, Math.PI / 2 - 0.35);
    log.position.y = 0.18;
    ring.add(log);
  }
  const ember = new THREE.Mesh(new THREE.CircleGeometry(0.45, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff7a3a }));
  ember.position.y = 0.04;
  ring.add(ember);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.92, depthWrite: false });
  const flameMat2 = new THREE.MeshBasicMaterial({ color: 0xff6a2a, transparent: true, opacity: 0.85, depthWrite: false });
  const flames: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Mesh(facet(new THREE.ConeGeometry(0.16 + (i === 0 ? 0.1 : 0), 0.7 + (i === 0 ? 0.4 : 0), 5)), i % 2 ? flameMat2 : flameMat);
    const a = i * 1.3;
    f.position.set(i === 0 ? 0 : Math.cos(a) * 0.16, 0.45, i === 0 ? 0 : Math.sin(a) * 0.16);
    ring.add(f);
    flames.push(f);
  }
  const fireLight = new THREE.PointLight(0xff9a4a, 6, 18, 1.6);
  fireLight.position.set(firePos.x, firePos.y + 1.1, firePos.z);
  fireLight.castShadow = false;
  group.add(fireLight);
  collision.addCircle(firePos.x, firePos.z, 0.8, firePos.y - 1, firePos.y + 0.3, { walkable: false, tag: 'fire' });
  // log seats
  for (const [ox, oz, ry] of [[2.2, 0.6, 0.3], [-1.6, 1.9, 1.9], [0.2, -2.3, -0.2]] as [number, number, number][]) {
    const seat = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.25, 0.27, 1.6, 7), seed++, 0.02), std(0x8b5a3c));
    seat.rotation.set(0, ry, Math.PI / 2);
    seat.position.set(firePos.x + ox, firePos.y + 0.22, firePos.z + oz);
    seat.castShadow = seat.receiveShadow = true;
    group.add(seat);
    collision.addBox(firePos.x + ox, firePos.z + oz, 0.8, 0.27, ry, firePos.y - 1, firePos.y + 0.48, { walkable: true });
  }
  // crates
  const crateGeo = () => {
    const parts = [solid(facet(new THREE.BoxGeometry(0.8, 0.6, 0.6)), 0xc98a52)];
    for (const y of [-0.22, 0.22]) parts.push(tf(solid(new THREE.BoxGeometry(0.84, 0.08, 0.64), 0x9a6338), [0, y, 0]));
    parts.push(tf(solid(new THREE.BoxGeometry(0.08, 0.62, 0.64), 0x9a6338), [-0.3, 0, 0]), tf(solid(new THREE.BoxGeometry(0.08, 0.62, 0.64), 0x9a6338), [0.3, 0, 0]));
    return merge(parts);
  };
  for (const [ox, oy, oz, ry] of [[-8, 0.3, 0.5, 0.2], [-8.3, 0.9, 0.6, 0.6], [-7.2, 0.3, 1.2, -0.3]] as [number, number, number, number][]) {
    const cr = new THREE.Mesh(crateGeo(), MAT.painted);
    cr.position.set(cx + ox, cy + oy, cz + oz);
    cr.rotation.y = ry;
    cr.castShadow = cr.receiveShadow = true;
    group.add(cr);
  }
  collision.addBox(cx - 7.8, cz + 0.8, 0.9, 0.7, 0, cy - 1, cy + 1.2, { walkable: true });
  // lantern post
  const lp = new THREE.Vector3(cx + 1.5, cy, cz - 5.5);
  const post = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.07, 0.09, 2.6, 6)), std(0x8b5a3c));
  post.position.set(lp.x, lp.y + 1.3, lp.z);
  post.castShadow = true;
  group.add(post);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.07), std(0x8b5a3c));
  arm.position.set(lp.x + 0.3, lp.y + 2.5, lp.z);
  group.add(arm);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.26, 6), new THREE.MeshStandardMaterial({ color: 0xffd38a, emissive: 0xffa53a, emissiveIntensity: 2 }));
  glass.position.set(lp.x + 0.6, lp.y + 2.25, lp.z);
  group.add(glass);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.14, 6), std(0x3a3030));
  cap.position.set(lp.x + 0.6, lp.y + 2.43, lp.z);
  group.add(cap);
  const lanternLight = new THREE.PointLight(0xffb05a, 0, 14, 1.8);
  lanternLight.position.copy(glass.position);
  group.add(lanternLight);
  collision.addCircle(lp.x, lp.z, 0.15, lp.y - 1, lp.y + 2.6);
  // pennant string from tent pole to lantern post
  const pennants: THREE.BufferGeometry[] = [];
  const pa = new THREE.Vector3(cx - 3.0, cy + 1.95, cz - 4.2), pb = new THREE.Vector3(lp.x, lp.y + 2.45, lp.z);
  for (let i = 1; i < 9; i++) {
    const t = i / 9;
    const p = pa.clone().lerp(pb, t);
    p.y -= Math.sin(t * Math.PI) * 0.45;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.13, 0, 0, 0.13, 0, 0, 0, -0.3, 0], 3));
    tri.computeVertexNormals();
    solid(tri, i % 3 === 0 ? 0xfbe3c4 : i % 3 === 1 ? 0xf2665a : 0x7fb0c4);
    tf(tri, [p.x - cx, p.y - cy, p.z - cz], [0, Math.atan2(pb.x - pa.x, pb.z - pa.z) + Math.PI / 2, 0]);
    pennants.push(tri);
  }
  const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(pa, pa.clone().lerp(pb, 0.5).add(new THREE.Vector3(0, -0.5, 0)), pb), 12, 0.012, 3), std(0xe8d3a0));
  group.add(rope);
  const flags = new THREE.Mesh(merge(pennants), MAT.cloth);
  flags.position.set(cx, cy, cz);
  group.add(flags);
  // drying rack with fish
  const rack = new THREE.Group();
  rack.position.set(cx + 4.5, cy, cz - 1);
  rack.rotation.y = 0.9;
  group.add(rack);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.6, 5), std(0x9a6338));
    leg.position.set(s * 0.8, 0.8, 0); rack.add(leg);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.8, 5), std(0x9a6338));
  bar.rotation.z = Math.PI / 2; bar.position.y = 1.55; rack.add(bar);
  for (let i = 0; i < 4; i++) {
    const fish = new THREE.Mesh(facet(new THREE.OctahedronGeometry(0.12, 0)).scale(0.6, 2.0, 0.35), std(i % 2 ? 0x7fb0c4 : 0xa894c1));
    fish.position.set(-0.55 + i * 0.37, 1.3, 0);
    rack.add(fish);
  }
  collision.addBox(rack.position.x, rack.position.z, 0.9, 0.15, 0.9, cy - 1, cy + 1.6, { walkable: false });

  // signpost
  const signPos = new THREE.Vector3(-46, heightAt(-46, 95), 95);
  const signPost = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.06, 0.08, 1.9, 5)), std(0x8b5a3c));
  signPost.position.set(signPos.x, signPos.y + 0.95, signPos.z);
  group.add(signPost);
  const signTex = (text: string) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d')!;
    g.fillStyle = '#c98a52'; g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#9a6338'; for (let i = 0; i < 4; i++) g.fillRect(0, 14 + i * 14, 256, 2);
    g.fillStyle = '#4a2a1c'; g.font = 'bold 30px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 128, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const board = (text: string, y: number, ang: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.32, 0.05), [std(0x9a6338), std(0x9a6338), std(0x9a6338), std(0x9a6338),
      new THREE.MeshStandardMaterial({ map: signTex(text), roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: signTex(text), roughness: 0.9 })]);
    m.position.set(signPos.x + Math.sin(ang) * 0.5, signPos.y + y, signPos.z + Math.cos(ang) * 0.5);
    m.rotation.y = ang + Math.PI / 2;
    m.castShadow = true;
    group.add(m);
  };
  board('Ruínas  →', 1.65, Math.PI / 2 - 0.25);
  board('↑  Bosque', 1.25, Math.PI - 0.1);
  collision.addCircle(signPos.x, signPos.z, 0.15, signPos.y - 1, signPos.y + 2);

  // ===== Pier + boat =====
  const [qx, qz] = POI.pier;
  const pierLen = POI.pierEnd[1] - qz;
  const deckY = 2.3;
  const plankGeo = paint(facet(new THREE.BoxGeometry(2.2, 0.12, 0.42), 9, 0.01), (_c, _n, i) => (i % 5 ? COL.wood : COL.woodDark));
  const planks = new THREE.InstancedMesh(plankGeo, MAT.painted, Math.ceil(pierLen / 0.48) + 2);
  let k = 0;
  for (let z = 0; z < pierLen; z += 0.48) {
    planks.setMatrixAt(k++, new THREE.Matrix4().compose(new THREE.Vector3(qx + range(r, -0.04, 0.04), deckY, qz + z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, range(r, -0.03, 0.03), 0)), new THREE.Vector3(1, 1, 1)));
  }
  planks.count = k;
  planks.castShadow = planks.receiveShadow = true;
  group.add(planks);
  for (let z = 0; z <= pierLen; z += 4) for (const s of [-1, 1]) {
    const gy = heightAt(qx + s, qz + z);
    const h = deckY - gy + 0.3;
    const p = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.13, 0.15, h, 6)), std(0x6e4630));
    p.position.set(qx + s * 1.05, gy + h / 2 - 0.25, qz + z);
    p.castShadow = true;
    group.add(p);
  }
  collision.addBox(qx, qz + pierLen / 2, 1.1, pierLen / 2 + 0.2, 0, deckY - 1.2, deckY + 0.06, { walkable: true, tag: 'pier' });
  // Stairs from the deck down to the beach (the deck starts ~2 m above the sand): low steps the player can walk up
  {
    const rise = 0.24, run = 0.5;
    const stepGeo = paint(facet(new THREE.BoxGeometry(2.0, 0.1, run + 0.04), 11, 0.01), (_c, _n, i) => (i % 4 ? COL.wood : COL.woodDark));
    const stringer = std(0x6e4630);
    let top = deckY - rise, z = qz - run / 2 - 0.2;
    const firstZ = z;
    let lastZ = z, lastTop = top;
    while (top > heightAt(qx, z) + 0.05) {
      const s = new THREE.Mesh(stepGeo, MAT.painted);
      s.position.set(qx, top, z);
      s.castShadow = s.receiveShadow = true;
      group.add(s);
      const gy = heightAt(qx, z);
      // a post under each side of the step, down to the sand
      for (const sx of [-1, 1]) {
        const h = top - gy + 0.2;
        const p = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.07, 0.08, h, 5)), stringer);
        p.position.set(qx + sx * 0.95, gy + h / 2 - 0.2, z);
        group.add(p);
      }
      // boxes overlap their neighbours so the foot never falls into a seam between two steps
      collision.addBox(qx, z, 1.0, run / 2 + 0.18, 0, gy - 1, top + 0.05, { walkable: true, tag: 'pier' });
      lastZ = z; lastTop = top;
      top -= rise; z -= run;
    }
    // handrails along both sides
    // from the bottom step up to the deck edge, 0.85 m above the treads
    const lo = new THREE.Vector3(0, lastTop + 0.85, lastZ - 0.2), hi = new THREE.Vector3(0, deckY + 0.85, firstZ + 0.45);
    const dir = hi.clone().sub(lo);
    const len = dir.length();
    dir.normalize();
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(facet(new THREE.BoxGeometry(0.08, 0.08, len)), stringer);
      rail.position.set(qx + sx * 0.98, (lo.y + hi.y) / 2, (lo.z + hi.z) / 2);
      rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      rail.castShadow = true;
      group.add(rail);
      // a newel post at the foot of the stairs
      const gy = heightAt(qx + sx * 0.98, lo.z);
      const post = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.06, 0.07, lo.y - gy + 0.1, 5)), stringer);
      post.position.set(qx + sx * 0.98, (lo.y + gy) / 2, lo.z);
      group.add(post);
    }
  }
  // Quaternius ships pack (CC0), repainted: Dona Nai's rowboat and a sailboat moored off the pier end
  const boatPalette: Record<string, [string, number]> = {
    Wood: ['base', 0xc98a52], DarkWood: ['base', 0x8a5634], LightWood: ['base', 0xd9a86a],
    Sail: ['base', 0xf3e6cc], Steel: ['base', 0x5b5866], String: ['base', 0xc9b48a],
  };
  /** baked prop scaled so its longest horizontal side is `len`, keel at y = 0 */
  const bakedBoat = (name: PropName, len: number) => {
    const g = bakeProp(name, boatPalette);
    const geo = g && Object.values(g)[0];
    if (!geo) return null;
    const bb = geo.boundingBox!;
    const long = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
    const m = new THREE.Mesh(geo, MAT.painted);
    m.scale.setScalar(len / long);
    // longest side along local Z, like the procedural hull
    if (bb.max.x - bb.min.x > bb.max.z - bb.min.z) m.rotation.y = Math.PI / 2;
    m.position.y = -bb.min.y * (len / long) - 0.35;
    m.castShadow = m.receiveShadow = true;
    const o = new THREE.Group();
    o.add(m);
    return o;
  };
  const boats: THREE.Object3D[] = [];
  const sail = bakedBoat('BoatWSail', 6.5);
  if (sail) {
    sail.position.set(qx - 6.5, 0, qz + pierLen - 3);
    sail.rotation.y = -0.35;
    group.add(sail);
    boats.push(sail);
    collision.addBox(sail.position.x, sail.position.z, 1.1, 3.0, sail.rotation.y, -3, 3.5, { walkable: false, tag: 'boat' });
  }
  // wooden stairs from the end of the deck down into the water (east side, by the rowboat)
  {
    const g = bakeProp('Dock_Stairs', boatPalette);
    const geo = g && Object.values(g)[0];
    if (geo) {
      const bb = geo.boundingBox!;
      const k = (deckY + 0.06 + 1.2) / (bb.max.y - bb.min.y);
      const m = new THREE.Mesh(geo, MAT.painted);
      m.scale.setScalar(k);
      m.position.set(qx + 1.1 - bb.min.z * k, deckY + 0.06 - bb.max.y * k, qz + pierLen - 2.5 + ((bb.max.x + bb.min.x) / 2) * k);
      m.rotation.y = Math.PI / 2;
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      // walkable treads: about 0.35 m per step, from the deck down past the low-tide line
      const run = (bb.max.z - bb.min.z) * k * 0.82, steps = 9, top = deckY + 0.06;
      for (let i = 1; i <= steps; i++) {
        // each tread box reaches back to the deck edge, so there are no seams to fall through
        const reach = (i * run) / steps;
        collision.addBox(qx + 1.1 + reach / 2, m.position.z, reach / 2, 1.0, 0, -4, top - i * 0.35, { walkable: true, tag: 'pier' });
      }
    }
  }
  const glbBoat = bakedBoat('Boat', 3.8);
  const boat = glbBoat ?? new THREE.Group();
  if (!glbBoat) {
  const hull = new THREE.Mesh(facet(new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)).scale(0.75, 0.45, 1.9), std(0xc98a52));
  hull.castShadow = true;
  boat.add(hull);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 4, 16).rotateX(Math.PI / 2).scale(0.75, 1, 1.9), std(0x9a6338));
  boat.add(rim);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 0.3), std(0x9a6338));
  bench.position.y = -0.12; boat.add(bench);
  }
  boat.position.set(qx + 2.6, 0, qz + 16);
  boat.rotation.y = 0.15;
  group.add(boat);

  // ===== Waterfall + lagoon =====
  const [wx, wz] = POI.pond;
  let rim2 = Infinity;
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; rim2 = Math.min(rim2, heightAt(wx + Math.cos(a) * 13, wz + Math.sin(a) * 13)); }
  const pondLevel = Math.max(2.0, rim2 - 0.35);
  let waterfall: Structures['waterfall'] = null;
  {
    // march from the pond towards the cliff until the ground rises well above the pond
    const dir = new THREE.Vector2(POI.cliff[0] - wx, POI.cliff[1] - wz).normalize();
    let top: THREE.Vector3 | null = null, foot: THREE.Vector3 | null = null;
    for (let d = 4; d < 60; d += 0.5) {
      const x = wx + dir.x * d, z = wz + dir.y * d, h = heightAt(x, z);
      if (!foot && h > pondLevel + 1.2) foot = new THREE.Vector3(x - dir.x * 1.2, pondLevel, z - dir.y * 1.2);
      if (h > pondLevel + 10) { top = new THREE.Vector3(x + dir.x * 0.5, h, z + dir.y * 0.5); break; }
    }
    if (top && foot) {
      const height = top.y - pondLevel + 0.2;
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform float uTime; uniform vec3 uLight; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
          void main(){
            float x = floor(vUv.x * 14.0);
            float s = fract(vUv.y * 3.0 + uTime * (1.2 + h(vec2(x,1.0)) * 0.6) + h(vec2(x, 2.0)));
            float streak = smoothstep(0.35, 0.0, abs(s - 0.5)) ;
            vec3 col = mix(vec3(0.55, 0.85, 0.88), vec3(1.0), streak * 0.7 + (1.0 - vUv.y) * 0.25);
            float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
            gl_FragColor = vec4(col * uLight, (0.62 + streak * 0.3) * edge);
          }`,
      });
      const geo = new THREE.PlaneGeometry(3.2, height, 1, 8);
      // bend outwards a little like a curtain falling from the lip
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) { const k2 = (pos.getY(i) / height) + 0.5; pos.setZ(i, (1 - k2) * (1 - k2) * -1.6 + 0.3); }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      const mid = new THREE.Vector3((top.x + foot.x) / 2, pondLevel + height / 2 - 0.1, (top.z + foot.z) / 2);
      mesh.position.copy(mid);
      mesh.lookAt(wx, mid.y, wz);
      mesh.renderOrder = 3;
      group.add(mesh);
      waterfall = { mesh, mat, base: new THREE.Vector3(foot.x, pondLevel, foot.z) };
    }
  }

  // ===== Fragments of the sky =====
  const fragDefs: { name: string; pos: THREE.Vector3 }[] = [
    { name: 'Coração do anel', pos: new THREE.Vector3(rcx, heightAt(rcx, rcz) + 0.5, rcz) },
    { name: 'Altar profundo', pos: new THREE.Vector3(px, heightAt(px, pz) + 0.8, pz) },
    { name: 'Luz da árvore rubra', pos: new THREE.Vector3(POI.redTree[0] + 3.5, heightAt(POI.redTree[0] + 3.5, POI.redTree[1] + 2) + 0.05, POI.redTree[1] + 2) },
  ];
  const fragMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.25, emissive: 0x47e6dc, emissiveIntensity: 1.6 });
  const fragments = fragDefs.map((f, i) => {
    const m = new THREE.Group();
    const crystal = new THREE.Mesh(crystalGeo(50 + i, 4, 1.1), fragMat);
    crystal.castShadow = true;
    m.add(crystal);
    const base = new THREE.Mesh(rockGeo(60 + i, 0.35, 0.6), MAT.painted);
    base.position.y = -0.15;
    m.add(base);
    m.position.copy(f.pos);
    group.add(m);
    const light = new THREE.PointLight(0x5ff2e8, 2.5, 9, 1.8);
    light.position.copy(f.pos).add(new THREE.Vector3(0, 0.9, 0));
    group.add(light);
    return { id: i, mesh: m as THREE.Object3D, light, pos: f.pos.clone(), name: f.name };
  });
  // decorative crystals embedded in ruin stones (the mystery everywhere)
  const decoCrystals = new THREE.InstancedMesh(crystalGeo(77, 3, 0.6), fragMat, 16);
  const spots: [number, number][] = [[dx + 0.2, dz - 4.5], [dx + 0.2, dz + 4.6], [rcx + 5, rcz + 1], [92, 45], [120, 14], [px + 6, pz - 3], [sx + 1.7, sz - 1], [POI.cliff[0] - 18, POI.cliff[1] + 10], [140, 50], [100, 30]];
  spots.forEach(([x, z], i) => decoCrystals.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, heightAt(x, z) + (i < 2 ? 1.2 : 0), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(range(r, -0.5, 0.5), r() * 6, range(r, -0.5, 0.5))), new THREE.Vector3(1, 1, 1))));
  decoCrystals.count = spots.length;
  group.add(decoCrystals);

  // treasure chest on the islet
  const chestPos = new THREE.Vector3(sx + 0.2, sh + 0.2, sz + 0.3);
  const chest = new THREE.Group();
  chest.position.copy(chestPos);
  chest.rotation.y = 0.3;
  const chestBody = new THREE.Mesh(facet(new THREE.BoxGeometry(0.9, 0.5, 0.6)), std(0x9a6338));
  chestBody.position.y = 0.25; chestBody.castShadow = true;
  chest.add(chestBody);
  const lid = new THREE.Group();
  lid.position.set(0, 0.5, -0.3);
  const lidMesh = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 6, 1, false, 0, Math.PI)).rotateZ(Math.PI / 2), std(0xc98a52));
  lidMesh.position.z = 0.3;
  lid.add(lidMesh);
  chest.add(lid);
  for (const s of [-1, 1]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 0.62), std(0xd8b060, { metalness: 0.4, roughness: 0.5 })); band.position.set(s * 0.3, 0.25, 0); chest.add(band); }
  group.add(chest);
  collision.addBox(chestPos.x, chestPos.z, 0.45, 0.3, 0.3, chestPos.y - 1, chestPos.y + 0.6, { walkable: true });

  // merge all static ruin geometry into one draw call
  const merged = new THREE.Mesh(merge(staticParts), MAT.painted);
  merged.castShadow = merged.receiveShadow = true;
  merged.name = 'ruinsStatic';
  group.add(merged);

  return {
    group,
    door: { slabL, slabR, symbol, collider: doorCollider, pos: new THREE.Vector3(wallX - 2.4, doorBase, dz), light: doorLight, sockets, inner: doorInner },
    fragments,
    chest: { lid, pos: chestPos, group: chest },
    campfire: { pos: firePos, light: fireLight, flames, ember },
    lantern: { light: lanternLight, glass },
    boat,
    boats,
    waterfall,
    pondLevel,
    symbolPlates: [symbol, circ],
    sign: signPos,
  };
}
