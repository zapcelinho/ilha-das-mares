// Camp dressing from the Quaternius Medieval Village pack (CC0), repainted in the island palette:
// a stew cauldron by the fire, a bench, barrels and supplies, and a little trading stall by the beach path.
import * as THREE from 'three';
import { bakeProp, type PropName } from '../render/assets';
import { MAT } from '../render/materials';
import type { CollisionWorld } from './collision';
import { heightAt } from './terrain';

const PALETTE: Record<string, [string, number]> = {
  Wood: ['base', 0xc98a52], DarkWood: ['base', 0x9a6338], Wood_Side: ['base', 0xd9a86a],
  Stone: ['base', 0xb5abab], DarkMetal: ['base', 0x4a4552], Soup: ['base', 0xe0a060], Orange: ['base', 0xf08a3a],
  Bag: ['base', 0xe6d3a8], Bag_Inside: ['base', 0xb88a5a], Leather: ['base', 0x8b5a3c], Hay: ['base', 0xe8cf7a],
  RoofTiles_Red: ['base', 0xe8664f], Beige: ['base', 0xf3e3c6],
};

/** [model, x, z, rotY, height (m), collider: 'box' | 'circle' | null, walkable] */
type Spot = [PropName, number, number, number, number, 'box' | 'circle' | null, boolean];
const FIRE: [number, number] = [-58, 98];
const facing = (x: number, z: number) => Math.atan2(FIRE[0] - x, FIRE[1] - z);

const SPOTS: Spot[] = [
  ['Cauldron', -55.9, 100.9, facing(-55.9, 100.9), 0.8, 'circle', false],
  ['Bench_1', -61.7, 101.4, facing(-61.7, 101.4) + Math.PI, 0.6, 'box', true],
  ['Barrel', -70.6, 98.6, 0, 1.05, 'circle', false],
  ['Barrel', -69.4, 99.5, 0.7, 1.0, 'circle', false],
  ['Bags', -68.3, 94.4, 0.4, 0.5, 'box', true],
  ['Package_1', -70.3, 94.9, -0.5, 0.45, 'box', true],
  ['MarketStand_1', -67.2, 103.8, Math.PI, 2.7, 'box', false],
  ['Crate', -65.4, 104.6, 0.3, 0.75, 'box', true],
  ['Bag_Open', -68.9, 105.2, 1.2, 0.35, null, false],
];

export function buildCampProps(collision: CollisionWorld): THREE.Group | null {
  const group = new THREE.Group();
  group.name = 'campProps';
  const cache = new Map<PropName, { geo: THREE.BufferGeometry; h: number } | null>();
  const get = (name: PropName) => {
    if (!cache.has(name)) {
      const g = bakeProp(name, PALETTE);
      const geo = g ? Object.values(g)[0] : null;
      cache.set(name, geo ? { geo, h: geo.boundingBox!.max.y - geo.boundingBox!.min.y } : null);
    }
    return cache.get(name)!;
  };
  let placed = 0;
  for (const [name, x, z, ry, height, col, walkable] of SPOTS) {
    const g = get(name);
    if (!g) continue;
    const k = height / g.h;
    const y = heightAt(x, z) - 0.03;
    const m = new THREE.Mesh(g.geo, MAT.painted);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.scale.setScalar(k);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    placed++;
    if (!col) continue;
    const bb = g.geo.boundingBox!;
    const hx = ((bb.max.x - bb.min.x) / 2) * k, hz = ((bb.max.z - bb.min.z) / 2) * k;
    if (col === 'circle') collision.addCircle(x, z, Math.max(hx, hz) * 0.9, y - 1, y + height, { walkable, tag: 'prop' });
    else collision.addBox(x, z, hx, hz, ry, y - 1, y + height, { walkable, tag: 'prop' });
  }
  return placed ? group : null;
}
