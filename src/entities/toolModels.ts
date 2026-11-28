import * as THREE from 'three';
import { COL, facet, merge, paint, solid, tf } from '../render/geo';
import { MAT } from '../render/materials';
import type { ToolId } from '../gameplay/items';

const wood = () => paint(facet(new THREE.CylinderGeometry(0.022, 0.028, 0.62, 6), 1, 0.003), (_c, _n, i) => (i % 3 ? COL.wood : COL.woodDark));
const ropeWrap = (y: number) => solid(new THREE.CylinderGeometry(0.034, 0.034, 0.06, 6), COL.rope).translate(0, y, 0);
const stone = (seed: number) => paint(facet(new THREE.IcosahedronGeometry(0.08, 0), seed, 0.012), (_c, n) => (n.y > 0.4 ? COL.rockLight : COL.rock));

/** Hand-held torch (left hand): stick + fibre wrap; the flame is added by the player (FlameFx). */
export function buildTorchModel(): { root: THREE.Group; tip: THREE.Object3D } {
  const root = new THREE.Group();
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
export function buildTool(id: ToolId): THREE.Object3D | null {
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
