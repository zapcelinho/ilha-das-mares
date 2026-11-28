import * as THREE from 'three';

/** Pooled instanced chunky particles (chips, leaves, splashes, sparks). */
export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private n: number;
  private pos: Float32Array; private vel: Float32Array; private life: Float32Array; private max: Float32Array;
  private size: Float32Array; private grav: Float32Array; private spin: Float32Array;
  private next = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler();
  private v = new THREE.Vector3(); private s = new THREE.Vector3();
  private c = new THREE.Color();

  constructor(capacity = 600) {
    this.n = capacity;
    const geo = new THREE.IcosahedronGeometry(0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.0 });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.pos = new Float32Array(capacity * 3); this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity); this.max = new Float32Array(capacity);
    this.size = new Float32Array(capacity); this.grav = new Float32Array(capacity); this.spin = new Float32Array(capacity);
    for (let i = 0; i < capacity; i++) { this.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); this.mesh.setColorAt(i, this.c.set(0xffffff)); }
  }

  burst(at: THREE.Vector3, count: number, color: THREE.ColorRepresentation, opts: { speed?: number; up?: number; size?: number; life?: number; gravity?: number; spread?: number } = {}) {
    const col = new THREE.Color(color);
    for (let k = 0; k < count; k++) {
      const i = this.next; this.next = (this.next + 1) % this.n;
      const sp = opts.speed ?? 3, sprd = opts.spread ?? 1;
      this.pos.set([at.x + (Math.random() - 0.5) * 0.3 * sprd, at.y + Math.random() * 0.2, at.z + (Math.random() - 0.5) * 0.3 * sprd], i * 3);
      const a = Math.random() * Math.PI * 2;
      this.vel.set([Math.cos(a) * sp * Math.random() * sprd, (opts.up ?? 3) * (0.6 + Math.random() * 0.6), Math.sin(a) * sp * Math.random() * sprd], i * 3);
      this.max[i] = this.life[i] = (opts.life ?? 0.9) * (0.7 + Math.random() * 0.6);
      this.size[i] = (opts.size ?? 0.09) * (0.6 + Math.random() * 0.8);
      this.grav[i] = opts.gravity ?? 14;
      this.spin[i] = Math.random() * 10;
      this.c.copy(col).offsetHSL(0, 0, (Math.random() - 0.5) * 0.1);
      this.mesh.setColorAt(i, this.c);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number, groundAt: (x: number, z: number) => number) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      this.vel[j + 1] -= this.grav[i] * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const g = groundAt(this.pos[j], this.pos[j + 2]);
      if (this.pos[j + 1] < g + this.size[i] * 0.5) { this.pos[j + 1] = g + this.size[i] * 0.5; this.vel[j] *= 0.6; this.vel[j + 2] *= 0.6; this.vel[j + 1] *= -0.25; }
      const k = this.life[i] <= 0 ? 0 : Math.min(1, this.life[i] / (this.max[i] * 0.4));
      this.spin[i] += dt * 6;
      this.q.setFromEuler(this.e.set(this.spin[i], this.spin[i] * 0.7, 0));
      this.s.setScalar(this.size[i] * k);
      this.m.compose(this.v.set(this.pos[j], this.pos[j + 1], this.pos[j + 2]), this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
