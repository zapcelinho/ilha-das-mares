import * as THREE from 'three';
import { range, rng } from '../core/math';
import { COL, bladesGeo, facet, flowerGeo, merge, paint, rockGeo, solid, tf, treeGeo } from '../render/geo';
import { MAT } from '../render/materials';
import { bakeProp } from '../render/assets';
import type { CollisionWorld } from './collision';
import { POI } from './layout';
import { InstancedSet, composeM, forestMask, scatter } from './scatter';
import { heightAt } from './terrain';

/** Non-interactive dressing: grass, flowers, ferns, boulders, coral, seaweed, the red landmark tree. */
export function buildDecor(collision: CollisionWorld, density: number): { group: THREE.Group; glowMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  group.name = 'decor';
  const add = (geos: THREE.BufferGeometry[], mat: THREE.Material, spots: ReturnType<typeof scatter>, sc: [number, number], cast = false, yOff = 0, tilt = 0) => {
    const sets = geos.map((g, i) => {
      const s = new InstancedSet(g, mat, spots.length + 1, { cast, name: `decor_${i}` });
      group.add(s.mesh);
      return s;
    });
    for (const s of spots) {
      const v = Math.floor(s.r() * geos.length);
      const k = range(s.r, sc[0], sc[1]);
      sets[v].add(composeM(s.x, s.y + yOff, s.z, s.r() * 6.28, k, range(s.r, -tilt, tilt), range(s.r, -tilt, tilt)));
    }
    sets.forEach((s) => s.finalize());
    return sets;
  };
  const D = (n: number) => Math.round(n * density);

  // grass tufts — dense near the playable heart, sparse far
  const tufts = [0, 1, 2].map((i) => bladesGeo(2000 + i, 9, 0.45, 0.28, 0x5f9158, 0xb5d077));
  add(tufts, MAT.grass, scatter({ count: D(5200), seed: 2001, minH: 2.9, maxH: 40, minNormalY: 0.82, avoidPaths: 1.2 }), [0.8, 1.5]);
  // beach grass
  const beachGrass = [bladesGeo(2100, 12, 0.7, 0.3, 0x9aa25a, 0xe6dc9a)];
  add(beachGrass, MAT.grass, scatter({ count: D(500), seed: 2101, minH: 1.8, maxH: 3.2, minNormalY: 0.85 }), [0.8, 1.3]);
  // ---- beach dressing from the Quaternius nature packs (CC0), repainted in the island palette ----
  {
    const one = (g: Record<string, THREE.BufferGeometry> | null) => (g ? Object.values(g) : []);
    // fallen coconut halves on the sand, white flesh up
    const coco = one(bakeProp('Coconut_Half', { DarkBrown: ['base', 0x8a5a36], White: ['base', 0xf6ecd9] },
      new THREE.Matrix4().makeRotationX(-Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(0.45, 0.45, 0.45)).premultiply(new THREE.Matrix4().makeTranslation(0, 0.15, 0))));
    if (coco.length) add(coco, MAT.painted, scatter({ count: D(70), seed: 3101, minH: 1.6, maxH: 3.8, minNormalY: 0.85, avoidPaths: 1 }), [0.8, 1.2], true, 0.03);
    // low beach plants where the sand meets the grass
    const leafy = { Green: ['leaves', 0x7fb35a], DarkGreen: ['leaves', 0x5f9a55] } as Record<string, [string, number]>;
    const plants = [...one(bakeProp('Plant_1', leafy)), ...one(bakeProp('Plant_3', leafy))];
    if (plants.length) add(plants, MAT.foliage, scatter({ count: D(260), seed: 3201, minH: 2.4, maxH: 6, minNormalY: 0.82, avoidPaths: 1.2 }), [0.9, 1.6], true);
    // round bushes a little further inland
    const bush = one(bakeProp('Bush_1', { Green: ['leaves', 0x6fa856] }));
    if (bush.length) add(bush, MAT.foliage, scatter({ count: D(70), seed: 3301, minH: 3.5, maxH: 12, minNormalY: 0.82, avoidPaths: 2, minSpacing: 3, keepOut: [{ p: POI.pond, r: 12 }] }), [0.9, 1.5], true, -0.05);
  }

  // flowers (coral, rose, white, yellow)
  const flowers = [flowerGeo(1, 0xf2665a), flowerGeo(2, 0xe68c9b), flowerGeo(3, 0xfdf3e6), flowerGeo(4, 0xffd166), flowerGeo(5, 0xb48fd8)];
  add(flowers, MAT.painted, scatter({ count: D(900), seed: 2201, minH: 3, maxH: 30, minNormalY: 0.85, avoidPaths: 1.4, mask: (x, z) => 1.1 - forestMask(x, z) * 0.6 }), [0.8, 1.4]);
  // ferns in the forest
  const fern = (seed: number) => {
    const r = rng(seed);
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const g = new THREE.ConeGeometry(0.16, 0.9, 3, 1);
      g.scale(1, 1, 0.25);
      g.translate(0, 0.45, 0);
      g.rotateX(0.9 + range(r, -0.2, 0.2));
      g.rotateY((i / 6) * Math.PI * 2);
      parts.push(paint(facet(g), (_c, n) => COL.leafDark.clone().lerp(COL.leaf, n.y * 0.5 + 0.5)));
    }
    return merge(parts);
  };
  add([fern(1), fern(2)], MAT.foliage, scatter({ count: D(420), seed: 2301, minH: 3, maxH: 30, minNormalY: 0.82, mask: (x, z) => forestMask(x, z) ** 2, avoidPaths: 1.5 }), [0.8, 1.4]);
  // mushrooms that glow faintly at night
  const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, emissive: 0x3fd9d0, emissiveIntensity: 0 });
  const mush = merge([
    solid(new THREE.CylinderGeometry(0.03, 0.04, 0.16, 5).translate(0, 0.08, 0), 0xf1e6d2),
    paint(facet(new THREE.SphereGeometry(0.1, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2)).translate(0, 0.15, 0), () => new THREE.Color(0x7fd8d0)),
    solid(new THREE.CylinderGeometry(0.02, 0.03, 0.1, 5).translate(0.1, 0.05, 0.05), 0xf1e6d2),
    paint(facet(new THREE.SphereGeometry(0.06, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2)).translate(0.1, 0.09, 0.05), () => new THREE.Color(0x9fe8e0)),
  ]);
  add([mush], glowMat, scatter({ count: D(160), seed: 2401, minH: 3, maxH: 30, minNormalY: 0.85, mask: (x, z) => forestMask(x, z) ** 2 }), [0.9, 1.6]);
  // pebbles
  add([rockGeo(2501, 0.12, 0.2), rockGeo(2502, 0.16, 0.2)], MAT.painted, scatter({ count: D(700), seed: 2501, minH: -2, maxH: 30, minNormalY: 0.7 }), [0.6, 1.6]);

  // big decorative boulders: beach line, in the surf (as in the concept art) and on the cliff
  const boulderGeos = [0, 1, 2, 3, 4].map((i) => rockGeo(2600 + i, 1, 0.55));
  const boulderSpots = [
    ...scatter({ count: 34, seed: 2601, minH: -2.2, maxH: 1.2, minNormalY: 0.7, minSpacing: 7, keepOut: [{ p: POI.plaza, r: 18 }] }),
    ...scatter({ count: 26, seed: 2602, minH: 6, maxH: 40, minNormalY: 0.0, maxNormalY: 0.85, area: { center: POI.cliff, radius: 48 }, minSpacing: 6 }),
    ...scatter({ count: 10, seed: 2603, minH: 2, maxH: 6, minNormalY: 0.6, area: { center: POI.pond, radius: 22 }, minSpacing: 5 }),
  ];
  const bsets = boulderGeos.map((g, i) => { const s = new InstancedSet(g, MAT.painted, boulderSpots.length, { cast: true, name: `boulder_${i}` }); group.add(s.mesh); return s; });
  for (const s of boulderSpots) {
    const k = range(s.r, 1.2, 2.8);
    const v = Math.floor(s.r() * boulderGeos.length);
    bsets[v].add(composeM(s.x, s.y - 0.25 * k, s.z, s.r() * 6.28, k, range(s.r, -0.15, 0.15), range(s.r, -0.15, 0.15)));
    collision.addCircle(s.x, s.z, 0.95 * k, s.y - 2, s.y + 0.55 * k, { walkable: true, tag: 'boulder' });
  }
  bsets.forEach((s) => s.finalize());

  // seaweed and coral on the flats / islet shallows
  const weed = [bladesGeo(2700, 7, 0.5, 0.2, 0x3e7a5a, 0x7fb35a)];
  add(weed, MAT.grass, scatter({ count: D(500), seed: 2701, minH: -2.5, maxH: -0.2, minNormalY: 0.8 }), [0.8, 1.5]);
  const coral = (seed: number, color: number) => {
    const r = rng(seed);
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) {
      const h = range(r, 0.3, 0.7);
      const g = facet(new THREE.CylinderGeometry(0.03, 0.06, h, 4));
      g.translate(0, h / 2, 0);
      g.rotateZ(range(r, -0.7, 0.7)); g.rotateX(range(r, -0.5, 0.5));
      parts.push(g);
    }
    return paint(merge(parts), () => new THREE.Color(color).offsetHSL(0, 0, (r() - 0.5) * 0.1));
  };
  add([coral(1, 0xf2665a), coral(2, 0xe68c9b), coral(3, 0xffa36c), coral(4, 0xb48fd8)], MAT.painted,
    [...scatter({ count: D(160), seed: 2801, minH: -3.5, maxH: -0.6, minNormalY: 0.7, area: { center: POI.islet, radius: 45 } }),
     ...scatter({ count: D(120), seed: 2802, minH: -2.5, maxH: -0.5, minNormalY: 0.75, area: { center: POI.flats, radius: 70 } })], [0.8, 1.8], true);
  // starfish
  const star = (() => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, rr = i % 2 ? 0.06 : 0.16;
      if (i === 0) shape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else shape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 });
    g.rotateX(-Math.PI / 2);
    return solid(facet(g), 0xf2665a);
  })();
  add([star], MAT.painted, scatter({ count: D(60), seed: 2901, minH: -1.5, maxH: 0.8, minNormalY: 0.85 }), [0.8, 1.3], false, 0.02);

  // The red landmark tree on the cliff crown
  const red = treeGeo(4242, true);
  const redScale = 2.7;
  const [rx, rz] = POI.redTree;
  const ry = heightAt(rx, rz);
  const redTree = new THREE.Group();
  const t1 = new THREE.Mesh(red.trunk, MAT.painted); t1.castShadow = true;
  const t2 = new THREE.Mesh(red.canopy, MAT.foliage); t2.castShadow = true;
  redTree.add(t1, t2);
  redTree.position.set(rx, ry - 0.2, rz);
  redTree.scale.setScalar(redScale);
  redTree.name = 'redTree';
  group.add(redTree);
  collision.addCircle(rx, rz, 0.8, ry - 1, ry + 6, { tag: 'tree' });
  // fallen red petals around it
  const petals = new THREE.InstancedMesh(solid(new THREE.CircleGeometry(0.07, 5).rotateX(-Math.PI / 2), 0xf2665a), MAT.painted, 140);
  const pr = rng(77);
  for (let i = 0; i < 140; i++) {
    const a = pr() * 6.28, d = Math.sqrt(pr()) * 7;
    const x = rx + Math.cos(a) * d, z = rz + Math.sin(a) * d;
    petals.setMatrixAt(i, composeM(x, heightAt(x, z) + 0.03, z, pr() * 6, range(pr, 0.7, 1.4)));
  }
  petals.receiveShadow = true;
  group.add(petals);

  // a waterfall-fed lagoon: rocks ring
  void tf;
  return { group, glowMat };
}
