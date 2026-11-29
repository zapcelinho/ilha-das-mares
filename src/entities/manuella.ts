// Manuella: the player's older sister, who looks after Caju in the corral by the camp. She gives the player the first mount.
import * as THREE from 'three';
import { dampAngle } from '../core/math';
import { CharacterRig, MANUELLA_LOOK } from './characterRig';
import { useRigModel } from './mixamoBody';
import { std } from '../render/materials';
import { facet } from '../render/geo';
import type { CollisionWorld } from '../world/collision';
import { MANUELLA } from '../world/layout';
import { heightAt } from '../world/terrain';

export class Manuella {
  readonly rig = new CharacterRig(MANUELLA_LOOK);
  readonly pos = new THREE.Vector3();
  readonly name = 'Manuella';
  yaw = 0;
  talking = false;
  private waveT = 0;
  private greeted = false;
  readonly corral = new THREE.Group();
  /** where the horse grazes before it is given */
  readonly horseHome = new THREE.Vector3();

  constructor(collision: CollisionWorld) {
    const [cx, cz] = MANUELLA.corral;
    const R = MANUELLA.radius;
    // girl stands just outside the gate, facing the camp
    const gate = MANUELLA.gateYaw;
    this.pos.set(cx + Math.sin(gate) * (R + 1.4), 0, cz + Math.cos(gate) * (R + 1.4));
    this.pos.y = heightAt(this.pos.x, this.pos.z);
    this.yaw = gate;
    this.horseHome.set(cx, heightAt(cx, cz), cz - 1);
    useRigModel('manuella', this.rig); // the Meshy model; without it she stays procedural
    this.buildCorral(collision);
  }
  get object() { return this.rig.root; }

  /** round fence with a gap (gate) towards the camp, hay and a water trough */
  private buildCorral(collision: CollisionWorld) {
    const [cx, cz] = MANUELLA.corral;
    const R = MANUELLA.radius;
    const wood = std(0x9a6338), woodDark = std(0x6e4630), hay = std(0xe8c870), water = new THREE.MeshStandardMaterial({ color: 0x5fc8d0, roughness: 0.2 });
    const N = 16;
    const gateA = MANUELLA.gateYaw;
    const isGate = (a: number) => Math.abs(Math.atan2(Math.sin(a - gateA), Math.cos(a - gateA))) < 0.32;
    const postGeo = facet(new THREE.CylinderGeometry(0.09, 0.11, 1.35, 6), 3, 0.01);
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
      const x0 = cx + Math.sin(a0) * R, z0 = cz + Math.cos(a0) * R;
      const x1 = cx + Math.sin(a1) * R, z1 = cz + Math.cos(a1) * R;
      const y0 = heightAt(x0, z0);
      const post = new THREE.Mesh(postGeo, woodDark);
      post.position.set(x0, y0 + 0.6, z0); post.castShadow = true;
      this.corral.add(post);
      const mid = (a0 + a1) / 2;
      if (isGate(mid)) continue;
      const len = Math.hypot(x1 - x0, z1 - z0);
      const y1 = heightAt(x1, z1);
      for (const h of [0.55, 1.05]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, len + 0.12), wood);
        rail.position.set((x0 + x1) / 2, (y0 + y1) / 2 + h, (z0 + z1) / 2);
        rail.lookAt(x1, (y0 + y1) / 2 + h + (y1 - y0) / 2 * 0, z1);
        rail.castShadow = true;
        this.corral.add(rail);
      }
      collision.addBox((x0 + x1) / 2, (z0 + z1) / 2, 0.12, len / 2, Math.atan2(x1 - x0, z1 - z0), Math.min(y0, y1) - 1, Math.max(y0, y1) + 1.2, { walkable: false, tag: 'fence' });
    }
    // hay bale + trough inside
    const by = heightAt(cx - 3, cz - 2.5);
    const bale = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.55, 0.55, 0.8, 10), 7, 0.02), hay);
    bale.rotation.z = Math.PI / 2; bale.position.set(cx - 3, by + 0.55, cz - 2.5); bale.castShadow = true;
    const ty = heightAt(cx + 3.2, cz - 1);
    const trough = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.4, 0.55), wood); trough.position.set(cx + 3.2, ty + 0.25, cz - 1); trough.rotation.y = 0.4;
    const surf = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.02, 0.42), water); surf.position.set(cx + 3.2, ty + 0.44, cz - 1); surf.rotation.y = 0.4;
    for (const m of [trough, surf]) m.castShadow = true;
    this.corral.add(bale, trough, surf);
    collision.addCircle(cx - 3, cz - 2.5, 0.7, by - 1, by + 1.1, { walkable: true });
    collision.addBox(cx + 3.2, cz - 1, 0.7, 0.3, 0.4, ty - 1, ty + 0.45, { walkable: true });
    // a hand-painted name board on the gate post
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d')!;
    g.fillStyle = '#c98a52'; g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#4a2a1c'; g.font = 'bold 30px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('Curral do Caju', 128, 34);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.32, 0.05), [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: tex }), new THREE.MeshStandardMaterial({ map: tex })]);
    const sa = gateA + 0.4;
    const sx = cx + Math.sin(sa) * (R + 0.1), sz = cz + Math.cos(sa) * (R + 0.1);
    sign.position.set(sx, heightAt(sx, sz) + 1.5, sz);
    sign.rotation.y = sa;
    this.corral.add(sign);
  }

  greet() { this.waveT = 1.6; }

  update(dt: number, player: THREE.Vector3) {
    const d = Math.hypot(player.x - this.pos.x, player.z - this.pos.z);
    if (d < 9 && !this.greeted) { this.greeted = true; this.greet(); }
    if (d > 25) this.greeted = false;
    if (d < 8 || this.talking) this.yaw = dampAngle(this.yaw, Math.atan2(player.x - this.pos.x, player.z - this.pos.z), 5, dt);
    this.waveT = Math.max(0, this.waveT - dt);
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    this.rig.animate(dt, { speed: 0, grounded: true, swimming: false, crouch: false, vy: 0, action: this.waveT > 0 ? 'wave' : 'none', actionT: 0, combo: 0 });
  }
}
