import * as THREE from 'three';
import { damp, dampAngle } from '../core/math';
import { CharacterRig, ELDER } from './characterRig';
import type { CollisionWorld } from '../world/collision';
import { hourOf } from '../world/cycles';
import { POI } from '../world/layout';
import { heightAt } from '../world/terrain';

/** Dona Nai, the old fisher of the cove. Day: fishing at the pier. Dusk/night: by the campfire. */
export class Npc {
  readonly rig = new CharacterRig(ELDER);
  readonly pos = new THREE.Vector3();
  yaw = 0;
  readonly name = 'Dona Nai';
  private target = new THREE.Vector3();
  private mode: 'pier' | 'fire' | 'walk' = 'pier';
  private rod: THREE.Group;
  private line: THREE.Line;
  talking = false;
  private waveT = 0;

  constructor(private collision: CollisionWorld) {
    this.pos.set(POI.pierEnd[0] + 0.4, 2.36, POI.pierEnd[1] - 1.5);
    // fishing rod
    this.rod = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 2.2, 5), new THREE.MeshStandardMaterial({ color: 0x9a6338, roughness: 0.8 }));
    pole.position.y = 1.1;
    this.rod.add(pole);
    this.rod.rotation.x = Math.PI / 2 - 0.5;
    this.rig.handR.add(this.rod);
    const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, -3, 0)]);
    this.line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xf8f0e0, transparent: true, opacity: 0.6 }));
    this.line.frustumCulled = false;
  }
  get object() { return this.rig.root; }
  addTo(scene: THREE.Scene) { scene.add(this.rig.root, this.line); }

  greet() { this.waveT = 1.6; }

  update(dt: number, days: number, player: THREE.Vector3, waterLevel: number) {
    const h = hourOf(days);
    const wantFire = h >= 18.5 || h < 6.5;
    const goal = wantFire
      ? new THREE.Vector3(POI.campfire[0] - 1.6, 0, POI.campfire[1] + 2.2)
      : new THREE.Vector3(POI.pierEnd[0] + 0.4, 0, POI.pierEnd[1] - 1.5);
    this.target.copy(goal);
    const d = Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z);
    let speed = 0;
    if (!this.talking && d > 0.4) {
      this.mode = 'walk';
      // walk along the beach: from pier root to camp
      const via = new THREE.Vector3(POI.pier[0], 0, POI.pier[1] - 2);
      const onPier = this.pos.z > POI.pier[1] && Math.abs(this.pos.x - POI.pier[0]) < 1.3;
      const tgt = (wantFire && onPier) || (!wantFire && !onPier && Math.hypot(this.pos.x - via.x, this.pos.z - via.z) > 1) ? via : this.target;
      const dx = tgt.x - this.pos.x, dz = tgt.z - this.pos.z;
      const dd = Math.hypot(dx, dz) || 1;
      speed = 1.4;
      this.pos.x += (dx / dd) * speed * dt; this.pos.z += (dz / dd) * speed * dt;
      this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz), 6, dt);
    } else if (!this.talking) {
      this.mode = wantFire ? 'fire' : 'pier';
      this.yaw = dampAngle(this.yaw, wantFire ? Math.atan2(POI.campfire[0] - this.pos.x, POI.campfire[1] - this.pos.z) : 0, 4, dt);
    }
    if (this.talking) {
      this.yaw = dampAngle(this.yaw, Math.atan2(player.x - this.pos.x, player.z - this.pos.z), 6, dt);
    }
    this.pos.y = damp(this.pos.y, this.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.3).y, 12, dt);
    if (Number.isNaN(this.pos.y)) this.pos.y = heightAt(this.pos.x, this.pos.z);
    this.waveT = Math.max(0, this.waveT - dt);
    const fishing = this.mode === 'pier' && !this.talking;
    this.rod.visible = this.mode !== 'fire';
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    this.rig.animate(dt, {
      speed, grounded: true, swimming: false, crouch: false, vy: 0,
      action: this.waveT > 0 ? 'wave' : fishing ? 'fish' : 'none', actionT: 0, combo: 0, sitting: this.mode === 'fire' && !this.talking,
    });
    // fishing line from rod tip to the water
    this.line.visible = fishing;
    if (fishing) {
      this.rig.root.updateMatrixWorld(true);
      const tip = new THREE.Vector3(0, 2.2, 0).applyMatrix4(this.rod.matrixWorld);
      const bob = new THREE.Vector3(tip.x + Math.sin(this.yaw) * 0.3, waterLevel + Math.sin(days * 3000) * 0.03, tip.z + Math.cos(this.yaw) * 0.3);
      const p = this.line.geometry.attributes.position as THREE.BufferAttribute;
      p.setXYZ(0, tip.x, tip.y, tip.z); p.setXYZ(1, bob.x, bob.y, bob.z); p.needsUpdate = true;
    }
  }
}
