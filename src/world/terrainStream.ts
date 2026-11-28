import * as THREE from 'three';
import {
  CHUNKS_PER_TILE, CHUNK_M, FAR_M, buildFarData, buildNearChunk, chunkKey, createTerrainMaterial, farGeometry, type FarData,
} from './terrain';

/** Near chunks (2 m cells) within this many chunks of the player's chunk (7×7 = ±224 m). */
const NEAR_R = 3;
/** Far tiles (8 m cells) within this many tiles of the player's tile (7×7 tiles ≈ ±900 m, where the fog closes). */
const FAR_R = 3;
/** detailed chunks kept in memory after leaving (≈ 280 KB each) */
const PARKED = 90;

interface Near { ci: number; cj: number; mesh: THREE.Mesh | null; dying: boolean }
interface Far { ti: number; tj: number; data: FarData | null; mesh: THREE.Mesh | null; sig: string }

/**
 * Streams the terrain around the player: detailed chunks nearby, coarse tiles out to the fog, built a few per
 * frame inside a time budget. Far tiles leave holes where a detailed chunk is shown; a detailed chunk is only
 * dropped after the far tile under it has been rebuilt without the hole, so the ground never blinks.
 */
export class TerrainStreamer {
  readonly group = new THREE.Group();
  readonly material = createTerrainMaterial();
  private near = new Map<number, Near>();
  private far = new Map<number, Far>();
  /** recently dropped detailed chunks, kept ready (the starting island costs ~40 ms per chunk to paint) */
  private parked = new Map<number, { geo: THREE.BufferGeometry; maxH: number }>();
  private cc = [NaN, NaN];
  private tilesDirty = true;
  /** sea floor far below everything, following the camera (what used to be the fixed ring around the island) */
  private floor: THREE.Mesh;
  stats = { near: 0, far: 0, builtThisFrame: 0 };

  constructor() {
    this.group.name = 'terrain';
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(4000, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1e5a6e }));
    this.floor.position.y = -18;
    this.floor.name = 'seaFloor';
    this.floor.frustumCulled = false;
    this.group.add(this.floor);
  }

  /** Builds everything around (x, z) right away (boot, teleport, loading a save). */
  prime(x: number, z: number) {
    this.update(x, z, Infinity);
  }

  update(x: number, z: number, budgetMs = 4) {
    const t0 = performance.now(), deadline = t0 + budgetMs;
    this.floor.position.x = x; this.floor.position.z = z;
    const ci = Math.floor(x / CHUNK_M), cj = Math.floor(z / CHUNK_M);
    if (ci !== this.cc[0] || cj !== this.cc[1]) this.recenter(ci, cj);
    this.stats.builtThisFrame = 0;
    // 1) missing detailed chunks, nearest first
    for (;;) {
      const next = this.nextNear(ci, cj);
      if (!next) break;
      this.buildNear(next[0], next[1], Math.max(Math.abs(next[0] - ci), Math.abs(next[1] - cj)) <= 1);
      this.stats.builtThisFrame++;
      if (performance.now() > deadline) return;
    }
    // 2) far tiles that are missing or whose holes no longer match the detailed chunks
    if (this.tilesDirty) {
      const ti = Math.floor(x / FAR_M), tj = Math.floor(z / FAR_M);
      const todo: Far[] = [];
      for (let j = tj - FAR_R; j <= tj + FAR_R; j++) for (let i = ti - FAR_R; i <= ti + FAR_R; i++) {
        const key = chunkKey(i, j);
        let f = this.far.get(key);
        if (!f) this.far.set(key, (f = { ti: i, tj: j, data: null, mesh: null, sig: '?' }));
        if (f.sig !== this.signature(f)) todo.push(f);
      }
      todo.sort((a, b) => Math.hypot(a.ti - ti, a.tj - tj) - Math.hypot(b.ti - ti, b.tj - tj));
      for (const f of todo) {
        this.buildFar(f);
        this.stats.builtThisFrame++;
        if (performance.now() > deadline) return;
      }
      this.tilesDirty = false;
      // detailed chunks whose tile is gone (or that no tile covers) can go now
      for (const [k, n] of this.near) if (n.dying && !this.far.has(chunkKey(Math.floor(n.ci / CHUNKS_PER_TILE), Math.floor(n.cj / CHUNKS_PER_TILE)))) this.dropNear(k, n);
    }
  }

  private recenter(ci: number, cj: number) {
    this.cc = [ci, cj];
    for (const n of this.near.values()) {
      const d = Math.max(Math.abs(n.ci - ci), Math.abs(n.cj - cj));
      n.dying = d > NEAR_R + 1;
      // a chunk next to the player keeps its sea floor (diving); rebuild it if it was skipped as too deep
      if (d <= 1 && !n.mesh && !n.dying) { const k = chunkKey(n.ci, n.cj); this.near.delete(k); }
    }
    const ti = Math.floor(ci / CHUNKS_PER_TILE), tj = Math.floor(cj / CHUNKS_PER_TILE);
    for (const [k, f] of this.far) {
      if (Math.max(Math.abs(f.ti - ti), Math.abs(f.tj - tj)) > FAR_R + 1) {
        this.disposeMesh(f.mesh);
        this.far.delete(k);
      }
    }
    this.tilesDirty = true;
  }

  private nextNear(ci: number, cj: number): [number, number] | null {
    let best: [number, number] | null = null, bd = Infinity;
    for (let j = cj - NEAR_R; j <= cj + NEAR_R; j++) for (let i = ci - NEAR_R; i <= ci + NEAR_R; i++) {
      const n = this.near.get(chunkKey(i, j));
      if (n) {
        if (n.dying) { n.dying = false; this.tilesDirty = true; }
        continue;
      }
      const d = Math.hypot(i - ci, j - cj);
      if (d < bd) { bd = d; best = [i, j]; }
    }
    return best;
  }

  private buildNear(ci: number, cj: number, keepDeep: boolean) {
    const key = chunkKey(ci, cj);
    const park = this.parked.get(key);
    if (park) this.parked.delete(key);
    const { geo, maxH } = park ?? buildNearChunk(ci, cj, keepDeep);
    let mesh: THREE.Mesh | null = null;
    if (geo) {
      mesh = new THREE.Mesh(geo, this.material);
      mesh.receiveShadow = true;
      // deep chunks never cast meaningful shadows
      mesh.castShadow = maxH > 4;
      mesh.name = `chunk_${ci}_${cj}`;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.group.add(mesh);
    }
    this.near.set(chunkKey(ci, cj), { ci, cj, mesh, dying: false });
    this.tilesDirty = true;
  }

  /** Which detailed chunks of the tile are shown (they become holes in it). */
  private signature(f: Far): string {
    let s = '';
    for (let j = 0; j < CHUNKS_PER_TILE; j++) for (let i = 0; i < CHUNKS_PER_TILE; i++) {
      const n = this.near.get(chunkKey(f.ti * CHUNKS_PER_TILE + i, f.tj * CHUNKS_PER_TILE + j));
      s += n && !n.dying ? '1' : '0';
    }
    return s;
  }

  private buildFar(f: Far) {
    const sig = this.signature(f);
    if (!f.data) f.data = buildFarData(f.ti, f.tj);
    this.disposeMesh(f.mesh);
    f.mesh = null;
    const geo = farGeometry(f.data, (local) => sig[local] === '1');
    if (geo) {
      f.mesh = new THREE.Mesh(geo, this.material);
      f.mesh.receiveShadow = true;
      f.mesh.castShadow = false;
      f.mesh.name = `far_${f.ti}_${f.tj}`;
      f.mesh.matrixAutoUpdate = false;
      f.mesh.updateMatrix();
      this.group.add(f.mesh);
    }
    f.sig = sig;
    // the tile now covers the chunks that were leaving: drop them
    for (let j = 0; j < CHUNKS_PER_TILE; j++) for (let i = 0; i < CHUNKS_PER_TILE; i++) {
      const k = chunkKey(f.ti * CHUNKS_PER_TILE + i, f.tj * CHUNKS_PER_TILE + j);
      const n = this.near.get(k);
      if (n?.dying) this.dropNear(k, n);
    }
    this.stats.near = this.near.size;
    this.stats.far = this.far.size;
  }

  private dropNear(k: number, n: Near) {
    if (n.mesh) {
      this.group.remove(n.mesh);
      this.parked.set(k, { geo: n.mesh.geometry, maxH: n.mesh.castShadow ? 5 : 0 });
      if (this.parked.size > PARKED) {
        const [oldK, old] = this.parked.entries().next().value!;
        old.geo.dispose();
        this.parked.delete(oldK);
      }
    }
    this.near.delete(k);
  }

  private disposeMesh(m: THREE.Mesh | null) {
    if (!m) return;
    this.group.remove(m);
    m.geometry.dispose();
  }

  /** Meshes currently drawn (debug/perf). */
  meshCount() {
    let c = 0;
    for (const n of this.near.values()) if (n.mesh) c++;
    for (const f of this.far.values()) if (f.mesh) c++;
    return c;
  }
}
