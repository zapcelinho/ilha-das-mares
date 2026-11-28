// Small library of imported GLB props (Quaternius, CC0 — see docs/CREDITOS.md).
// Everything is preloaded once during boot; afterwards `prop()` hands out cheap clones synchronously.
// If a file fails to load the game keeps working: callers fall back to their procedural models.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export const PROP_FILES = [
  'Axe', 'Spear', 'WoodenTorch', 'Shield_Round', 'FishingRod_Lvl1', 'Bandages', 'Potion3_Filled',
  'Chest_Closed', 'Chest_Open', 'Clownfish', 'BlueTang',
] as const;
export type PropName = (typeof PROP_FILES)[number];

const lib = new Map<PropName, { scene: THREE.Group; clips: THREE.AnimationClip[] }>();

export async function loadProps(onProgress?: (frac: number) => void): Promise<number> {
  const loader = new GLTFLoader();
  const base = `${import.meta.env.BASE_URL}models/itens/`;
  let done = 0;
  await Promise.all(PROP_FILES.map(async (name) => {
    try {
      const g = await loader.loadAsync(`${base}${name}.glb`);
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
