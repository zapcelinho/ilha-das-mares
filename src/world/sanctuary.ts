import * as THREE from 'three';
import { range, rng } from '../core/math';
import { blockGeo, crystalGeo, facet, merge, paint, rockGeo, tf } from '../render/geo';
import { MAT, std } from '../render/materials';
import type { CollisionWorld } from './collision';

/**
 * "Santuário Celeste": the floating island the Sun Door leads to (Chapter II).
 * It hangs in the sky off the island's east coast, where the door's beam points.
 */
export const SANCTUARY = { x: 205, y: 150, z: -110, radius: 15 };

export type MoonPhaseKey = 'crescente' | 'cheia' | 'minguante';
export const PILLAR_ORDER: MoonPhaseKey[] = ['crescente', 'cheia', 'minguante'];
const PHASE_NAME: Record<MoonPhaseKey, string> = { crescente: 'lua crescente', cheia: 'lua cheia', minguante: 'lua minguante' };

export interface Pillar { phase: MoonPhaseKey; name: string; pos: THREE.Vector3; crystal: THREE.MeshStandardMaterial; plate: THREE.MeshStandardMaterial; active: boolean }

export interface Sanctuary {
  group: THREE.Group;
  center: THREE.Vector3;
  arrival: THREE.Vector3;
  portal: { pos: THREE.Vector3; inner: THREE.MeshBasicMaterial; ring: THREE.Object3D };
  pillars: Pillar[];
  barrier: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; collider: ReturnType<CollisionWorld['addCircle']> };
  core: { group: THREE.Group; pos: THREE.Vector3; rings: THREE.Object3D[] };
  monolith: THREE.Vector3;
  hint: THREE.Vector3;
  light: THREE.PointLight;
  floaters: THREE.Object3D[];
  /** ground height under (x,z) when standing on the sanctuary, else null */
  groundAt(x: number, z: number): number | null;
  update(time: number, near: boolean): void;
}

function moonTexture(kind: MoonPhaseKey, emissive: boolean) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = emissive ? '#000' : '#8f86a8'; g.fillRect(0, 0, 128, 128);
  if (!emissive) for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? 'rgba(120,110,150,0.4)' : 'rgba(190,180,210,0.35)'; g.beginPath(); g.arc(Math.random() * 128, Math.random() * 128, 6 + Math.random() * 16, 0, 7); g.fill(); }
  const col = emissive ? '#fff' : '#e8e2f6';
  g.save(); g.translate(64, 64);
  g.strokeStyle = col; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 40, 0, Math.PI * 2); g.stroke();
  g.fillStyle = col; g.beginPath();
  if (kind === 'cheia') g.arc(0, 0, 30, 0, Math.PI * 2);
  else {
    const s = kind === 'crescente' ? 1 : -1;
    g.arc(0, 0, 30, -Math.PI / 2, Math.PI / 2, s < 0);
    g.ellipse(0, 0, 14, 30, 0, Math.PI / 2, -Math.PI / 2, s > 0);
  }
  g.fill(); g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = emissive ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  return t;
}

export function buildSanctuary(collision: CollisionWorld): Sanctuary {
  const S = SANCTUARY;
  const group = new THREE.Group();
  group.name = 'sanctuary';
  const r = rng(808);
  const parts: THREE.BufferGeometry[] = [];
  const skyStone = new THREE.Color(0xc9c2dc), skyStoneDark = new THREE.Color(0x9b93b5);

  // ---- floor tiles (pale lilac sky-stone) ----
  for (let gx = -15; gx <= 15; gx += 3) for (let gz = -15; gz <= 15; gz += 3) {
    const d = Math.hypot(gx, gz);
    if (d > S.radius - 0.8) continue;
    const g = blockGeo(1000 + gx * 31 + gz, 2.92, 0.7, 2.92, d > 11 ? 0.35 : 0.12, 0.03);
    paint(g, (c, n) => (n.y > 0.5 ? skyStone.clone().lerp(skyStoneDark, Math.abs(Math.sin(c.x * 3 + c.z * 5)) * 0.35) : skyStoneDark.clone()));
    parts.push(tf(g, [S.x + gx, S.y - 0.35, S.z + gz], [0, range(r, -0.02, 0.02), 0]));
  }
  // rim stones
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const g = blockGeo(1200 + i, 2.2, 0.9 + r() * 0.6, 1.2, 0.5);
    parts.push(tf(g, [S.x + Math.cos(a) * (S.radius - 0.4), S.y - 0.5, S.z + Math.sin(a) * (S.radius - 0.4)], [0, -a + Math.PI / 2, 0]));
  }
  // ---- the floating rock underneath ----
  const under = facet(new THREE.ConeGeometry(S.radius + 0.5, 26, 11, 4), 77, 0.9);
  under.rotateX(Math.PI);
  paint(under, (c) => {
    const k = Math.min(1, Math.max(0, -c.y / 13));
    return new THREE.Color(0x8d84a6).lerp(new THREE.Color(0x4e4766), k).lerp(new THREE.Color(0x6f8f5a), c.y > 11 ? 0.5 : 0);
  });
  parts.push(tf(under, [S.x, S.y - 13.6, S.z]));
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2, rr = range(r, 3, 11);
    parts.push(tf(rockGeo(1300 + i, range(r, 1.4, 2.6), 0.2, new THREE.Color(0x8a82a3)), [S.x + Math.cos(a) * rr, S.y - range(r, 8, 18), S.z + Math.sin(a) * rr]));
  }
  const floor = new THREE.Mesh(merge(parts), MAT.painted);
  floor.castShadow = floor.receiveShadow = true;
  group.add(floor);
  collision.addCircle(S.x, S.z, S.radius - 0.3, S.y - 30, S.y, { walkable: true, tag: 'sky' });

  // glowing circuit rings in the floor ("magic" that is really technology)
  const seamMat = new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.85, fog: false });
  for (const rad of [4.6, 10.5]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(rad - 0.08, rad + 0.08, 64).rotateX(-Math.PI / 2), seamMat);
    ring.position.set(S.x, S.y + 0.02, S.z);
    group.add(ring);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26;
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 5.8).rotateX(-Math.PI / 2), seamMat);
    line.position.set(S.x + Math.cos(a) * 7.55, S.y + 0.021, S.z + Math.sin(a) * 7.55);
    line.rotation.y = -a + Math.PI / 2;
    group.add(line);
  }
  // hanging crystals under the island
  const crystalMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.25, emissive: 0x9b7bff, emissiveIntensity: 1.3 });
  const hang: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, rr = range(r, 2, 10);
    const g = crystalGeo(1400 + i, 3, range(r, 1.2, 2.4));
    g.rotateX(Math.PI);
    paint(g, () => new THREE.Color(0xc9b8ff));
    hang.push(tf(g, [S.x + Math.cos(a) * rr, S.y - range(r, 3, 9), S.z + Math.sin(a) * rr]));
  }
  group.add(new THREE.Mesh(merge(hang), crystalMat));

  // ---- arrival pad + return portal (west edge, facing the island) ----
  const arrival = new THREE.Vector3(S.x - 10, S.y, S.z + 2);
  const portalPos = new THREE.Vector3(S.x - 13, S.y, S.z + 2);
  const ringGeo = paint(facet(new THREE.TorusGeometry(2.0, 0.28, 6, 18), 9, 0.04), () => skyStone.clone());
  const ring = new THREE.Mesh(ringGeo, MAT.painted);
  ring.position.set(portalPos.x, S.y + 2.2, portalPos.z);
  ring.rotation.y = Math.PI / 2;
  ring.castShadow = true;
  group.add(ring);
  const portalInner = new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const inner = new THREE.Mesh(new THREE.CircleGeometry(1.75, 24), portalInner);
  inner.position.copy(ring.position);
  inner.rotation.y = Math.PI / 2;
  group.add(inner);
  collision.addBox(portalPos.x, portalPos.z, 0.35, 2.3, 0, S.y - 1, S.y + 4.4, { walkable: false });

  // ---- three moon pillars ----
  const pillars: Pillar[] = [];
  const angles = [-Math.PI / 3, Math.PI / 3, Math.PI];
  // shuffled on purpose: the order is the puzzle
  const phases: MoonPhaseKey[] = ['cheia', 'minguante', 'crescente'];
  phases.forEach((phase, i) => {
    const a = angles[i];
    const px = S.x + Math.cos(a) * 8.2, pz = S.z + Math.sin(a) * 8.2;
    const geo: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 3; k++) geo.push(tf(blockGeo(1500 + i * 5 + k, 1.2 - k * 0.12, 1.0, 1.2 - k * 0.12, 0.15), [px, S.y + 0.5 + k * 1.0, pz], [0, range(r, -0.1, 0.1), 0]));
    geo.push(tf(blockGeo(1590 + i, 1.5, 0.3, 1.5, 0.1), [px, S.y + 3.1, pz]));
    const col = new THREE.Mesh(merge(geo), MAT.painted);
    col.castShadow = col.receiveShadow = true;
    group.add(col);
    collision.addCircle(px, pz, 0.75, S.y - 1, S.y + 3.3, { walkable: false });
    const plateMat = new THREE.MeshStandardMaterial({ map: moonTexture(phase, false), emissiveMap: moonTexture(phase, true), emissive: 0x9fd8ff, emissiveIntensity: 0.25, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), plateMat);
    const toC = Math.atan2(S.x - px, S.z - pz);
    plate.position.set(px + Math.sin(toC) * 0.62, S.y + 1.6, pz + Math.cos(toC) * 0.62);
    plate.rotation.y = toC;
    group.add(plate);
    const cMat = new THREE.MeshStandardMaterial({ color: 0xd8ccff, emissive: 0x9b7bff, emissiveIntensity: 0.15, roughness: 0.2, flatShading: true });
    const cr = new THREE.Mesh(crystalGeo(1600 + i, 3, 0.9), cMat);
    cr.position.set(px, S.y + 3.25, pz);
    group.add(cr);
    pillars.push({ phase, name: PHASE_NAME[phase], pos: new THREE.Vector3(px, S.y, pz), crystal: cMat, plate: plateMat, active: false });
  });

  // ---- central dais, barrier and the core ----
  const daisGeo: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    daisGeo.push(tf(blockGeo(1700 + i, 1.9, 0.5, 1.2, 0.05), [S.x + Math.cos(a) * 2.6, S.y + 0.25, S.z + Math.sin(a) * 2.6], [0, -a + Math.PI / 2, 0]));
  }
  daisGeo.push(tf(facet(new THREE.CylinderGeometry(2.3, 2.4, 0.5, 10)), [S.x, S.y + 0.25, S.z]));
  paint(daisGeo[daisGeo.length - 1], () => skyStone.clone());
  const dais = new THREE.Mesh(merge(daisGeo), MAT.painted);
  dais.castShadow = dais.receiveShadow = true;
  group.add(dais);
  collision.addCircle(S.x, S.z, 3.2, S.y - 1, S.y + 0.5, { walkable: true, tag: 'sky' });
  const barrierMat = new THREE.MeshBasicMaterial({ color: 0xa98cff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const barrier = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 5.5, 32, 1, true), barrierMat);
  barrier.position.set(S.x, S.y + 2.75, S.z);
  group.add(barrier);
  const barrierCol = collision.addCircle(S.x, S.z, 3.7, S.y - 1, S.y + 6, { walkable: false, tag: 'barrier' });

  const core = new THREE.Group();
  core.position.set(S.x, S.y + 2.4, S.z);
  const coreMat = new THREE.MeshStandardMaterial({ color: 0xf2ecff, emissive: 0xb59bff, emissiveIntensity: 2.4, roughness: 0.15, flatShading: true });
  core.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), coreMat));
  const rings: THREE.Object3D[] = [];
  for (let i = 0; i < 3; i++) {
    const rg = new THREE.Mesh(new THREE.TorusGeometry(0.95 + i * 0.32, 0.05, 6, 40), new THREE.MeshStandardMaterial({ color: 0xe8e2f6, emissive: 0x7fe8ff, emissiveIntensity: 1.4, roughness: 0.3 }));
    rg.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    core.add(rg);
    rings.push(rg);
  }
  group.add(core);

  // monolith with the inscription + hint stone at the arrival
  const monolith = new THREE.Vector3(S.x + 6, S.y, S.z + 9.5);
  const mono = new THREE.Mesh(paint(facet(new THREE.BoxGeometry(1.4, 3.6, 0.6), 31, 0.03), () => new THREE.Color(0x3a3352)), std(0xffffff, { vertexColors: true, roughness: 0.35, metalness: 0.2 }));
  mono.position.set(monolith.x, S.y + 1.8, monolith.z);
  mono.rotation.y = Math.atan2(S.x - monolith.x, S.z - monolith.z);
  mono.castShadow = true;
  group.add(mono);
  const monoLines = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.6), new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, map: circuitTexture() }));
  monoLines.position.set(monolith.x + Math.sin(mono.rotation.y) * 0.31, S.y + 1.9, monolith.z + Math.cos(mono.rotation.y) * 0.31);
  monoLines.rotation.y = mono.rotation.y;
  group.add(monoLines);
  collision.addBox(monolith.x, monolith.z, 0.7, 0.3, mono.rotation.y, S.y - 1, S.y + 3.6, { walkable: false });
  const hint = new THREE.Vector3(S.x - 8.5, S.y, S.z - 2.5);
  const hintStone = new THREE.Mesh(blockGeo(1800, 1.2, 0.9, 0.5, 0.1), MAT.painted);
  hintStone.position.set(hint.x, S.y, hint.z);
  hintStone.rotation.y = Math.PI / 2;
  group.add(hintStone);
  collision.addBox(hint.x, hint.z, 0.3, 0.6, 0, S.y - 1, S.y + 0.9, { walkable: true });

  // small floating rocks around the island
  const floaters: THREE.Object3D[] = [];
  for (let i = 0; i < 10; i++) {
    const a = r() * Math.PI * 2, rr = range(r, 19, 30);
    const m = new THREE.Mesh(rockGeo(1900 + i, range(r, 0.8, 2.2), 0.4, new THREE.Color(0x9b93b5)), MAT.painted);
    m.position.set(S.x + Math.cos(a) * rr, S.y + range(r, -6, 5), S.z + Math.sin(a) * rr);
    m.userData.baseY = m.position.y; m.userData.ph = r() * 6;
    m.castShadow = true;
    group.add(m);
    floaters.push(m);
  }

  const light = new THREE.PointLight(0xb59bff, 0, 30, 1.4);
  light.position.set(S.x, S.y + 4, S.z);
  group.add(light);

  const center = new THREE.Vector3(S.x, S.y, S.z);
  return {
    group, center, arrival, portal: { pos: portalPos, inner: portalInner, ring }, pillars,
    barrier: { mesh: barrier, mat: barrierMat, collider: barrierCol }, core: { group: core, pos: core.position.clone(), rings },
    monolith, hint, light, floaters,
    groundAt(x, z) {
      const d = Math.hypot(x - S.x, z - S.z);
      if (d < 3.2) return S.y + 0.5;
      return d < S.radius - 0.3 ? S.y : null;
    },
    update(time, near) {
      seamMat.opacity = 0.55 + 0.3 * Math.sin(time * 1.7);
      portalInner.opacity = 0.32 + 0.12 * Math.sin(time * 2.3);
      core.rotation.y = time * 0.6;
      core.position.y = S.y + 2.4 + Math.sin(time * 1.4) * 0.15;
      rings.forEach((rg, i) => { rg.rotation.x += 0.01 * (i + 1); rg.rotation.y += 0.013 * (2 - i); });
      for (const f of floaters) f.position.y = f.userData.baseY + Math.sin(time * 0.5 + f.userData.ph) * 0.6;
      light.intensity = near ? 6 + Math.sin(time * 2) * 0.8 : 0;
    },
  };
}

function circuitTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 160;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#fff'; g.lineWidth = 2;
  const r = rng(5);
  for (let i = 0; i < 14; i++) {
    let x = 8 + Math.floor(r() * 6) * 9, y = 6 + r() * 140;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 3; k++) { if (r() < 0.5) x += (r() < 0.5 ? -1 : 1) * 9; else y += 10 + r() * 14; g.lineTo(x, y); }
    g.stroke();
    g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fillStyle = '#fff'; g.fill();
  }
  return new THREE.CanvasTexture(c);
}
