// The dragon's cave as a place in the game: builds the cave and its dragon, wakes/updates the dragon only when it
// matters, and tells the game how "indoors" the player is (for the lighting and the torch).
import * as THREE from 'three';
import { damp } from '../core/math';
import { Dragon, type DragonSfx } from '../entities/dragon';
import type { CollisionWorld } from '../world/collision';
import { caveInside, DragonCave } from '../world/dragonCave';
import { DRAGON_CAVE } from '../world/layout';

export class DragonLair {
  readonly cave: DragonCave;
  readonly dragon: Dragon;
  /** smoothed 0..1: how deep inside the cave the player is */
  indoor = 0;

  constructor(scene: THREE.Scene, collision: CollisionWorld, sfx: DragonSfx) {
    this.cave = new DragonCave(collision);
    this.dragon = new Dragon(this.cave.lair, this.cave.lairYaw, { x: DRAGON_CAVE.center[0], z: DRAGON_CAVE.center[1], r: DRAGON_CAVE.radius - 3.5 }, sfx);
    this.dragon.fireLight = this.cave.glow;
    scene.add(this.cave.group, this.cave.glow, this.dragon.object, this.dragon.fire.mesh);
  }

  /** distance from the player to the middle of the cave */
  distance(p: THREE.Vector3) { return Math.hypot(p.x - DRAGON_CAVE.center[0], p.z - DRAGON_CAVE.center[1]); }

  /**
   * @param playing the game is in normal play (not a menu, cutscene or photo)
   */
  update(dt: number, time: number, player: THREE.Vector3, playerAlive: boolean, collision: CollisionWorld, playing: boolean) {
    const inside = caveInside(player.x, player.z);
    this.indoor = damp(this.indoor, inside, 3, dt);
    const dist = this.distance(player);
    const d = this.dragon;
    if (!d.lightBusy) this.cave.update(time, dist);
    const near = dist < 90;
    d.object.visible = near && (d.alive || d.object.visible);
    if (!near && d.state === 'sleeping') return;
    // it only hunts while the player is inside (the mouth tunnel counts)
    d.update(dt, player, playerAlive, collision, () => DRAGON_CAVE.floor, playing && inside > 0.25);
  }
}
