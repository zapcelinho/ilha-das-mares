// Small library of imported GLB props (Quaternius, CC0 — see docs/CREDITOS.md).
// Everything is preloaded once during boot; afterwards `prop()` hands out cheap clones synchronously.
// If a file fails to load the game keeps working: callers fall back to their procedural models.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const PROP_FILES = [
  'Axe', 'Spear', 'WoodenTorch', 'Shield_Round', 'FishingRod_Lvl1', 'Bandages', 'Potion3_Filled',
  'Chest_Closed', 'Chest_Open', 'Clownfish', 'BlueTang',
  // scenery (models/cenario)
  'PalmTree_1', 'PalmTree_2', 'PalmTree_3', 'PalmTree_4', 'Coconut_Half', 'Plant_1', 'Plant_3', 'Bush_1',
  'Cauldron', 'Bench_1', 'Barrel', 'Bags', 'Package_1', 'MarketStand_1', 'Crate', 'Bag_Open',
  // sea and boats (models/mar)
  'Boat', 'BoatWSail', 'Dock_Stairs', 'Dolphin', 'Manta_ray', 'Whale', 'Shark',
  // bow (models/itens) and animated creatures (models/criaturas)
  'Bow_Wooden', 'Arrow', 'Horse', 'Wolf', 'Spider', 'Snake',
] as const;
const CREATURES = new Set<string>(['Horse', 'Wolf', 'Spider', 'Snake']);
const SEA = new Set<string>(['Boat', 'BoatWSail', 'Dock_Stairs', 'Dolphin', 'Manta_ray', 'Whale', 'Shark']);
const SCENERY = new Set<string>(['PalmTree_1', 'PalmTree_2', 'PalmTree_3', 'PalmTree_4', 'Coconut_Half', 'Plant_1', 'Plant_3', 'Bush_1',
  'Cauldron', 'Bench_1', 'Barrel', 'Bags', 'Package_1', 'MarketStand_1', 'Crate', 'Bag_Open']);
export type PropName = (typeof PROP_FILES)[number];

const lib = new Map<PropName, { scene: THREE.Group; clips: THREE.AnimationClip[] }>();

export async function loadProps(onProgress?: (frac: number) => void): Promise<number> {
  const loader = new GLTFLoader();
  const base = (name: string) => `${import.meta.env.BASE_URL}models/${CREATURES.has(name) ? 'criaturas' : SEA.has(name) ? 'mar' : SCENERY.has(name) ? 'cenario' : 'itens'}/`;
  let done = 0;
  await Promise.all(PROP_FILES.map(async (name) => {
    try {
      const g = await loader.loadAsync(`${base(name)}${name}.glb`);
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.geometry.userData.prop = true;
        for (const mat of ([] as THREE.Material[]).concat(m.material)) {
          const s = mat as THREE.MeshStandardMaterial;
          // the pack ships fairly glossy materials; matte them to sit with the painted island
          if (s.isMeshStandardMaterial) { s.roughness = Math.max(s.roughness, 0.7); s.metalness = Math.min(s.metalness, 0.25); }
          // fins, blades and cloth are single planes in this pack
          mat.side = THREE.DoubleSide;
        }
      });
      lib.set(name, { scene: g.scene, clips: g.animations });
    } catch (e) {
      console.warn('[assets] falhou ao carregar', name, e);
    }
    onProgress?.(++done / PROP_FILES.length);
  }));
  return lib.size;
}

export const hasProp = (name: PropName) => lib.has(name);
export const propClips = (name: PropName) => lib.get(name)?.clips ?? [];

/**
 * A fresh copy of a prop. `recolor` maps a material name (as authored in the GLB) to a new colour;
 * those materials are cloned so the shared originals stay untouched.
 */
export function prop(name: PropName, opts: { recolor?: Record<string, number | THREE.Color>; emissive?: Record<string, [number, number]>; rigid?: boolean } = {}): THREE.Group | null {
  const src = lib.get(name);
  if (!src) return null;
  const root = (src.clips.length ? SkeletonUtils.clone(src.scene) : src.scene.clone(true)) as THREE.Group;
  if (opts.rigid) {
    // freeze skinned meshes in their rest pose as plain meshes (icons, props that never animate)
    root.updateMatrixWorld(true);
    const skinned: THREE.SkinnedMesh[] = [];
    root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) skinned.push(o as THREE.SkinnedMesh); });
    for (const sm of skinned) {
      const g = sm.geometry.clone();
      g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
      g.applyMatrix4(sm.matrixWorld).applyMatrix4(new THREE.Matrix4().copy(root.matrixWorld).invert());
      const m = new THREE.Mesh(g, sm.material);
      m.name = sm.name; m.castShadow = true;
      sm.parent?.remove(sm);
      root.add(m);
    }
  }
  if (opts.recolor || opts.emissive) {
    const cache = new Map<THREE.Material, THREE.Material>();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const swap = (mat: THREE.Material) => {
        const rc = opts.recolor?.[mat.name], em = opts.emissive?.[mat.name];
        if (rc === undefined && !em) return mat;
        if (!cache.has(mat)) {
          const c = (mat as THREE.MeshStandardMaterial).clone();
          if (rc !== undefined) c.color.set(rc);
          if (em) { c.emissive.set(em[0]); c.emissiveIntensity = em[1]; }
          cache.set(mat, c);
        }
        return cache.get(mat)!;
      };
      m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
    });
  }
  return root;
}

/** Scale a prop so its height (Y extent) equals `len`; returns the scale used. */
export function fitHeight(obj: THREE.Object3D, len: number) {
  obj.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj);
  const s = len / Math.max(1e-6, b.max.y - b.min.y);
  obj.scale.multiplyScalar(s);
  return s;
}

/**
 * Flatten a static prop into vertex-coloured geometries, one per group, so it can use the island's own
 * shared materials (flat shading, rim light, wind) and be instanced like the procedural vegetation.
 * `palette` maps a GLB material name to [group, colour]; unknown materials keep their colour in group 'base'.
 */
export function bakeProp(name: PropName, palette: Record<string, [string, number | THREE.Color]>, pre?: THREE.Matrix4): Record<string, THREE.BufferGeometry> | null {
  const src = lib.get(name);
  if (!src) return null;
  src.scene.updateMatrixWorld(true);
  const groups = new Map<string, THREE.BufferGeometry[]>();
  src.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = ([] as THREE.Material[]).concat(m.material);
    const geo = m.geometry;
    // split by material group when a mesh carries several
    const ranges = geo.groups.length ? geo.groups : [{ start: 0, count: geo.index ? geo.index.count : geo.attributes.position.count, materialIndex: 0 }];
    for (const r of ranges) {
      const mat = mats[r.materialIndex ?? 0] as THREE.MeshStandardMaterial;
      let part = geo.index ? geo.toNonIndexed() : geo.clone();
      if (geo.index) {
        // toNonIndexed keeps vertex order = index order, so the range maps 1:1
        part = sliceGeo(part, r.start, r.count);
      } else part = sliceGeo(part, r.start, r.count);
      for (const k of Object.keys(part.attributes)) if (k !== 'position' && k !== 'normal') part.deleteAttribute(k);
      part.applyMatrix4(m.matrixWorld);
      if (pre) part.applyMatrix4(pre);
      if (!part.attributes.normal) part.computeVertexNormals();
      const [grp, col] = palette[mat.name] ?? ['base', mat.color];
      const c = new THREE.Color(col);
      const n = part.attributes.position.count, arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      part.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      if (!groups.has(grp)) groups.set(grp, []);
      groups.get(grp)!.push(part);
    }
  });
  const out: Record<string, THREE.BufferGeometry> = {};
  for (const [k, list] of groups) {
    const g = mergeGeometries(list, false);
    if (g) { g.computeBoundingSphere(); g.computeBoundingBox(); out[k] = g; }
  }
  return out;
}

function sliceGeo(g: THREE.BufferGeometry, start: number, count: number) {
  const n = g.attributes.position.count;
  if (start === 0 && count >= n) return g;
  const out = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) {
    const at = a as THREE.BufferAttribute;
    out.setAttribute(k, new THREE.BufferAttribute((at.array as Float32Array).slice(start * at.itemSize, (start + count) * at.itemSize), at.itemSize));
  }
  return out;
}
