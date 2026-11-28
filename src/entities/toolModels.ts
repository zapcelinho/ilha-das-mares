import * as THREE from 'three';
import { COL, facet, merge, paint, solid, tf } from '../render/geo';
import { MAT } from '../render/materials';
import type { ToolId } from '../gameplay/items';
import { fitHeight, prop } from '../render/assets';

/** stone-age palette for the imported metal props: the island has no forge (yet) */
const STONE = { LightGrey: 0xc9bfc2, Steel: 0xa99ea8, LightSteel: 0xd6cdcd, Red: 0xe8d3a0 } as const;

const wood = () => paint(facet(new THREE.CylinderGeometry(0.022, 0.028, 0.62, 6), 1, 0.003), (_c, _n, i) => (i % 3 ? COL.wood : COL.woodDark));
const ropeWrap = (y: number) => solid(new THREE.CylinderGeometry(0.034, 0.034, 0.06, 6), COL.rope).translate(0, y, 0);
const stone = (seed: number) => paint(facet(new THREE.IcosahedronGeometry(0.08, 0), seed, 0.012), (_c, n) => (n.y > 0.4 ? COL.rockLight : COL.rock));

/** Hand-held torch (left hand): stick + fibre wrap; the flame is added by the player (FlameFx). */
export function buildTorchModel(): { root: THREE.Group; tip: THREE.Object3D } {
  const root = new THREE.Group();
  const glb = prop('WoodenTorch');
  if (glb) {
    // the pack's torch: wooden handle, metal cup and a yellow "flame" cone we hide (FlameFx draws the fire)
    glb.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).name === 'Yellow') m.visible = false; });
    const s = fitHeight(glb, 0.62);
    glb.position.y = 0.58 * s; // handle bottom at the fist
    root.add(glb);
    const tip = new THREE.Object3D();
    tip.position.set(0, 0.58 * s + 2.0 * s, 0);
    root.add(tip);
    root.rotation.set(0.35, 0, 0.15);
    root.position.set(0, -0.03, 0.02);
    return { root, tip };
  }
  const stick = paint(facet(new THREE.CylinderGeometry(0.03, 0.022, 0.62, 6), 2, 0.003), (_c, _n, i) => (i % 3 ? COL.wood : COL.woodDark));
  const head = paint(facet(new THREE.CylinderGeometry(0.06, 0.045, 0.16, 7), 3, 0.008), () => new THREE.Color(0x5a3a22));
  const wrap = solid(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 6), COL.rope);
  const m = new THREE.Mesh(merge([tf(stick, [0, 0.2, 0]), tf(head, [0, 0.52, 0]), tf(wrap, [0, 0.42, 0])]), MAT.painted);
  m.castShadow = true;
  root.add(m);
  const tip = new THREE.Object3D();
  tip.position.set(0, 0.6, 0);
  root.add(tip);
  // held upright-ish, slightly forward
  root.rotation.set(0.35, 0, 0.15);
  root.position.set(0, -0.03, 0.02);
  return { root, tip };
}

/** Tool meshes are built pointing along +Y from the grip (origin) and attached to the hand. */
/** Imported models for the hand-held tools; null when the GLB is missing (procedural fallback below). */
function glbTool(id: ToolId): THREE.Object3D | null {
  const spec: Partial<Record<ToolId, { name: 'Axe' | 'Spear' | 'FishingRod_Lvl1'; len: number; recolor?: Record<string, number> }>> = {
    machado: { name: 'Axe', len: 0.66, recolor: { LightGrey: STONE.LightGrey, Red: STONE.Red } },
    lanca: { name: 'Spear', len: 1.75, recolor: { Steel: STONE.Steel, LightSteel: STONE.LightSteel } },
    vara: { name: 'FishingRod_Lvl1', len: 1.5 },
  };
  const sp = spec[id];
  if (!sp) return null;
  const g = prop(sp.name, { recolor: sp.recolor });
  if (!g) return null;
  fitHeight(g, sp.len);
  const holder = new THREE.Group();
  holder.add(g);
  // models are authored along +Y with the grip near the origin, like ours
  holder.rotation.x = Math.PI / 2;
  holder.position.set(0, -0.02, -0.04);
  if (id === 'vara') {
    const tip = new THREE.Object3D();
    tip.name = 'rodTip';
    tip.position.set(0, 4.92 * g.scale.y, 0);
    holder.add(tip);
  }
  return holder;
}

/** Round wooden shield worn on the left forearm while blocking. */
export function buildShield(): THREE.Object3D {
  const g = prop('Shield_Round', { recolor: { Steel: 0x8a6a4a, LightSteel: 0xd8b060 } });
  const holder = new THREE.Group();
  if (g) {
    fitHeight(g, 0.62);
    holder.add(g);
  } else {
    const disc = paint(facet(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 10), 6, 0.004), (_c, n) => (Math.abs(n.y) > 0.8 ? COL.wood : COL.woodDark));
    disc.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(disc, MAT.painted); m.castShadow = true;
    holder.add(m);
  }
  return holder;
}

export function buildTool(id: ToolId): THREE.Object3D | null {
  const imported = glbTool(id);
  if (imported) return imported;
  let g: THREE.BufferGeometry | null = null;
  switch (id) {
    case 'machado': {
      const head = stone(3); head.scale(1.6, 0.9, 0.5); head.translate(0.07, 0.28, 0);
      g = merge([tf(wood(), [0, 0.12, 0]), head, ropeWrap(0.26)]);
      break;
    }
    case 'picareta': {
      const head = stone(4); head.scale(2.6, 0.6, 0.55); head.translate(0, 0.3, 0);
      g = merge([tf(wood(), [0, 0.12, 0]), head, ropeWrap(0.3)]);
      break;
    }
    case 'porrete': {
      const club = paint(facet(new THREE.CylinderGeometry(0.07, 0.03, 0.6, 7), 5, 0.012), (_c, _n, i) => (i % 4 ? COL.wood : COL.woodDark));
      g = merge([tf(club, [0, 0.2, 0]), ropeWrap(-0.02)]);
      break;
    }
    case 'lanca': {
      const shaft = paint(facet(new THREE.CylinderGeometry(0.02, 0.024, 1.6, 6)), () => COL.wood);
      const tip = paint(facet(new THREE.ConeGeometry(0.05, 0.2, 4)), () => COL.rockLight);
      g = merge([tf(shaft, [0, 0.45, 0]), tf(tip, [0, 1.33, 0]), ropeWrap(1.2)]);
      break;
    }
    case 'vara': {
      const pole = paint(facet(new THREE.CylinderGeometry(0.008, 0.02, 1.5, 5)), () => COL.wood);
      g = merge([tf(pole, [0, 0.6, 0]), ropeWrap(0.05)]);
      break;
    }
    default:
      return null;
  }
  const m = new THREE.Mesh(g, MAT.painted);
  m.castShadow = true;
  // grip: tool extends forward from the fist
  m.rotation.x = Math.PI / 2;
  m.position.set(0, -0.02, -0.04);
  return m;
}

/** Stone-age arrow (Quaternius model, steel tip recoloured to flint); points along +Z from its nock. */
export function buildArrow(): THREE.Object3D {
  const holder = new THREE.Group();
  const g = prop('Arrow', { recolor: { Steel: STONE.Steel, LightSteel: STONE.LightSteel, Red: 0xf2665a } });
  if (g) {
    // scale by the longest side (the shaft), whatever axis the file uses
    g.updateMatrixWorld(true);
    let b = new THREE.Box3().setFromObject(g);
    const size = b.getSize(new THREE.Vector3());
    g.scale.multiplyScalar(0.78 / Math.max(size.x, size.y, size.z));
    // lay the shaft along +Z
    if (size.y >= size.x && size.y >= size.z) g.rotation.x = Math.PI / 2;
    else if (size.x >= size.z) g.rotation.y = Math.PI / 2;
    // the stone tip (recoloured steel) must point forward
    g.updateMatrixWorld(true);
    let tipZ = 0, n = 0;
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = ([] as THREE.Material[]).concat(m.material);
      if (mats.some((mt) => (mt as THREE.MeshStandardMaterial).color?.getHex() === STONE.Steel || (mt as THREE.MeshStandardMaterial).color?.getHex() === STONE.LightSteel)) {
        tipZ += new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()).z; n++;
      }
    });
    b = new THREE.Box3().setFromObject(g);
    // flip in an outer pivot (an Euler tweak on g itself would not reliably reverse the shaft)
    const pivot = new THREE.Group();
    pivot.add(g);
    if (n && tipZ / n < (b.min.z + b.max.z) / 2) pivot.rotation.y = Math.PI;
    pivot.updateMatrixWorld(true);
    b = new THREE.Box3().setFromObject(pivot);
    const shift = new THREE.Group();
    shift.add(pivot);
    shift.position.set(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -b.min.z); // nock at the origin
    holder.add(shift);
  } else {
    const shaft = paint(facet(new THREE.CylinderGeometry(0.012, 0.012, 0.74, 5)), () => COL.wood);
    const tip = paint(facet(new THREE.ConeGeometry(0.03, 0.09, 4)), () => COL.rockLight);
    const fl = solid(new THREE.BoxGeometry(0.004, 0.09, 0.06), 0xf2665a);
    const m = new THREE.Mesh(merge([tf(shaft, [0, 0.37, 0]), tf(tip, [0, 0.78, 0]), tf(fl, [0, 0.05, 0])]), MAT.painted);
    m.rotation.x = Math.PI / 2;
    holder.add(m);
  }
  holder.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = true; });
  return holder;
}

/** Wooden bow held in the LEFT fist, limbs vertical, facing forward. */
export function buildBow(): THREE.Object3D {
  const holder = new THREE.Group();
  const g = prop('Bow_Wooden', { recolor: { White: 0xf1e6cf } });
  if (g) {
    fitHeight(g, 1.15);
    g.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(g);
    const c = b.getCenter(new THREE.Vector3());
    g.position.sub(c); // grip at the fist
    holder.add(g);
  } else {
    const limb = paint(facet(new THREE.TorusGeometry(0.55, 0.022, 4, 12, Math.PI * 0.9)), () => COL.wood);
    limb.rotateZ(Math.PI / 2 - Math.PI * 0.45);
    holder.add(new THREE.Mesh(limb, MAT.painted));
  }
  holder.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = true; });
  // hanging from the hand (arm down) the bow points forward: rotate so its plane faces the target when the arm is raised
  holder.rotation.set(Math.PI / 2, 0, 0);
  holder.position.set(0, -0.03, 0.02);
  return holder;
}
