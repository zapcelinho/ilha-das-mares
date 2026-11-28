import * as THREE from 'three';
import { TerrainStreamer } from './terrainStream';
import { RollingField } from './rollingField';
import { groundSample, waterSample } from './terrain';

/**
 * Everything that follows the player through the endless archipelago: the terrain chunks, the water's depth
 * window and the grass ground window. `update` spends a small time budget per frame; a big jump (teleport,
 * loading a save, the sanctuary) is detected and everything around the new spot is built at once.
 */
export class WorldStream {
  readonly terrain = new TerrainStreamer();
  /** water depth: 1.2 km around the player, 3 m texels */
  readonly coarse = new RollingField(401, 1200, [1], waterSample, 150);
  /** grass ground (color + density) and its height, also the water's fine depth: 224 m, 0.9 m texels */
  readonly fine = new RollingField(256, 224, [4, 1], groundSample, 36);
  private last = new THREE.Vector2(NaN, NaN);

  prime(x: number, z: number) {
    this.terrain.prime(x, z);
    this.fine.buildNow(x, z);
    this.coarse.buildNow(x, z);
    this.last.set(x, z);
  }

  /** Returns true when it had to rebuild everything (the player jumped far). */
  update(x: number, z: number): boolean {
    if (!(Math.hypot(x - this.last.x, z - this.last.y) < 120)) { this.prime(x, z); return true; }
    this.last.set(x, z);
    this.terrain.update(x, z, 3);
    this.fine.update(x, z, 1.5);
    this.coarse.update(x, z, 1);
    return false;
  }
}
